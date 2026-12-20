"use client";

import * as React from "react";

export type ScannerStatus = "connected" | "disconnected" | "not_paired" | "unsupported";

type SerialPortLike = {
  open: (options: { baudRate: number }) => Promise<void>;
  close: () => Promise<void>;
  readable: ReadableStream<Uint8Array> | null;
  getInfo?: () => { usbVendorId?: number; usbProductId?: number };
};

type SerialNavigatorLike = {
  getPorts: () => Promise<SerialPortLike[]>;
  requestPort: () => Promise<SerialPortLike>;
  addEventListener: (type: "connect" | "disconnect", listener: () => void) => void;
  removeEventListener: (type: "connect" | "disconnect", listener: () => void) => void;
};

function getSerial(): SerialNavigatorLike | null {
  if (typeof navigator === "undefined") return null;
  return (navigator as unknown as { serial?: SerialNavigatorLike }).serial ?? null;
}

const SCANNER_MODE_KEY = "gm_pos_scanner_mode";

export function useBarcodeScanner({
  enabled,
  onScan,
  onStatusNotice,
}: {
  enabled: boolean;
  onScan: (code: string) => void;
  onStatusNotice?: (notice: { type: "ok" | "err"; text: string }) => void;
}) {
  const [status, setStatus] = React.useState<ScannerStatus>("not_paired");
  const [lastScannedCode, setLastScannedCode] = React.useState<string | null>(null);

  const onScanRef = React.useRef(onScan);
  onScanRef.current = onScan;

  const onNoticeRef = React.useRef(onStatusNotice);
  onNoticeRef.current = onStatusNotice;

  const portRef = React.useRef<SerialPortLike | null>(null);
  const readerRef = React.useRef<ReadableStreamDefaultReader<Uint8Array> | null>(null);
  const hadPairedPortRef = React.useRef(false);

  const triggerScan = React.useCallback((rawCode: string) => {
    const clean = rawCode.trim();
    if (!clean) return;
    setLastScannedCode(clean);
    onScanRef.current(clean);
  }, []);

  const stopReading = React.useCallback(async () => {
    try {
      await readerRef.current?.cancel();
    } catch {}
    readerRef.current = null;
    try {
      await portRef.current?.close();
    } catch {}
    portRef.current = null;
  }, []);

  const openAndReadPort = React.useCallback(
    async (port: SerialPortLike, notifyConnected = false) => {
      await stopReading();
      try {
        await port.open({ baudRate: 9600 });
        portRef.current = port;
        hadPairedPortRef.current = true;
        setStatus("connected");
        if (notifyConnected) {
          onNoticeRef.current?.({
            type: "ok",
            text: "Serial Barcode Scanner connected and synced.",
          });
        }

        if (!port.readable) return;
        const reader = port.readable.getReader();
        readerRef.current = reader;
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          if (!value) continue;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split(/[\r\n]+/);
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            if (line.trim()) {
              triggerScan(line);
            }
          }
        }
      } catch {
        if (hadPairedPortRef.current) {
          setStatus("disconnected");
        }
        throw new Error("Could not open serial port.");
      }
    },
    [stopReading, triggerScan],
  );

  const enableHidMode = React.useCallback((silent = false) => {
    try {
      localStorage.setItem(SCANNER_MODE_KEY, "hid");
    } catch {}
    setStatus("connected");
    if (!silent) {
      onNoticeRef.current?.({
        type: "ok",
        text: "USB / Bluetooth Scanner (HID) synced and ready.",
      });
    }
  }, []);

  const disconnectScanner = React.useCallback(async () => {
    try {
      localStorage.removeItem(SCANNER_MODE_KEY);
    } catch {}
    await stopReading();
    hadPairedPortRef.current = false;
    setStatus("not_paired");
  }, [stopReading]);

  // Auto-detect & auto-reconnect paired Web Serial or saved HID/Bluetooth scanner
  React.useEffect(() => {
    const savedHid = (() => {
      try {
        return localStorage.getItem(SCANNER_MODE_KEY) === "hid";
      } catch {
        return false;
      }
    })();

    const serial = getSerial();
    if (!serial) {
      setStatus(savedHid ? "connected" : "unsupported");
      return;
    }

    let cancelled = false;

    const syncPorts = async (fromConnectEvent = false) => {
      try {
        const ports = await serial.getPorts();
        if (cancelled) return;
        const usbPorts = ports.filter((p) => Boolean(p.getInfo?.()?.usbVendorId));
        if (usbPorts.length > 0 && usbPorts[0]) {
          hadPairedPortRef.current = true;
          void openAndReadPort(usbPorts[0], fromConnectEvent).catch(() => {});
        } else if (savedHid) {
          setStatus("connected");
        } else {
          setStatus(hadPairedPortRef.current ? "disconnected" : "not_paired");
        }
      } catch {
        if (!cancelled) setStatus(savedHid ? "connected" : "not_paired");
      }
    };

    const handleConnect = () => {
      void syncPorts(true);
    };

    const handleDisconnect = () => {
      void stopReading();
      hadPairedPortRef.current = true;
      setStatus("disconnected");
      onNoticeRef.current?.({
        type: "err",
        text: "Barcode scanner disconnected! Check USB cable or click Connect Scanner.",
      });
    };

    void syncPorts(false);
    serial.addEventListener("connect", handleConnect);
    serial.addEventListener("disconnect", handleDisconnect);

    return () => {
      cancelled = true;
      serial.removeEventListener("connect", handleConnect);
      serial.removeEventListener("disconnect", handleDisconnect);
      void stopReading();
    };
  }, [openAndReadPort, stopReading]);

  const connectSerialScanner = React.useCallback(async () => {
    const serial = getSerial();
    if (!serial) {
      onNoticeRef.current?.({
        type: "err",
        text: "USB Serial not supported in this browser (use Chrome/Edge, or scan directly in Keyboard-Wedge mode).",
      });
      return;
    }
    try {
      const port = await serial.requestPort();
      await openAndReadPort(port, true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (!msg.toLowerCase().includes("no port selected")) {
        setStatus("disconnected");
        onNoticeRef.current?.({
          type: "err",
          text: "Could not open selected serial port. If using a USB or Bluetooth scanner, choose HID / Keyboard Mode instead.",
        });
      }
    }
  }, [openAndReadPort]);

  // Global Keyboard-Wedge (HID) rapid-keystroke capture for Billing Counter
  React.useEffect(() => {
    if (!enabled) return;

    let buffer = "";
    let lastKeyAt = 0;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.key.startsWith("F") && e.key.length > 1) return;

      const target = e.target as HTMLElement | null;
      const isInputFocused =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      // Let the dedicated scan input handle its own Enter submit normally
      if (target?.dataset?.posScanInput === "true") {
        return;
      }

      const now = performance.now();
      const delta = now - lastKeyAt;
      lastKeyAt = now;

      if (e.key === "Enter") {
        if (buffer.length >= 4 && delta < 80) {
          e.preventDefault();
          const scanned = buffer;
          buffer = "";
          enableHidMode(true);
          triggerScan(scanned);
        } else {
          buffer = "";
        }
        return;
      }

      if (e.key.length === 1) {
        // Rapid burst (< 55ms between keys) indicates a hardware barcode scanner
        if (delta > 55) {
          buffer = e.key;
        } else {
          buffer += e.key;
        }
        // If user wasn't typing into another field, prevent stray characters
        if (!isInputFocused && buffer.length > 1 && delta <= 55) {
          e.preventDefault();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [enabled, enableHidMode, triggerScan]);

  return {
    scannerStatus: status,
    lastScannedCode,
    connectSerialScanner,
    enableHidMode,
    disconnectScanner,
  };
}
