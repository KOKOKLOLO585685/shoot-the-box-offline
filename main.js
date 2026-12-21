const { app, BrowserWindow } = require("electron");
const path = require("path");

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 760,
    minWidth: 960,
    minHeight: 540,
    autoHideMenuBar: true,
    icon: path.join(__dirname, "assets", "icon.png"),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  win.loadFile(path.join(__dirname, "index.html"));

  // مراقبة احتياطية: إذا أردت ربط إعلان الخسارة في Electron فقط
  win.webContents.on("did-finish-load", () => {
    win.webContents.executeJavaScript(`
      (() => {
        let lastState = null;
        setInterval(() => {
          if (typeof gameState !== "undefined" && gameState !== lastState) {
            lastState = gameState;
            if (gameState === "GAMEOVER" && typeof window.showLossAd === "function") {
              window.showLossAd(() => {});
            }
          }
        }, 200);
      })();
    `).catch(() => {});
  });
}

app.whenReady().then(() => {
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
