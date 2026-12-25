const { app, BrowserWindow, session } = require("electron");

const POS_URL = process.env.POS_URL || "https://pos.gmgarments.com";

function createWindow() {
  const win = new BrowserWindow({
    width: 1366,
    height: 820,
    minWidth: 1024,
    minHeight: 700,
    title: "GM Garments — Retail POS",
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  // Grant Web Serial permission automatically for USB/COM barcode scanners
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => {
    if (permission === "serial" || permission === "hid") return true;
    return true;
  });

  session.defaultSession.on("select-serial-port", (event, portList, _wc, callback) => {
    event.preventDefault();
    const usbPort = portList.find((p) => Boolean(p.vendorId));
    callback(usbPort ? usbPort.portId : portList[0]?.portId || "");
  });

  win.maximize();
  void win.loadURL(POS_URL);
}

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
