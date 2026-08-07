// Electron shell. This file exists only to put index.html in its own window —
// it holds no app logic and the app must keep working when index.html is opened
// directly in a browser over file://.
//
// The page is loaded with loadFile, deliberately, rather than from a bundled
// http server or a custom protocol:
//   - every asset path in index.html is document-relative, so file:// keeps
//     assets/fonts and assets/borders resolving with no changes;
//   - fetch to api.open5e.com sends `Origin: null` from file://, which that API
//     accepts (CORS_ORIGIN_ALLOW_ALL — see the note in open5e.js). A custom
//     scheme would be an opaque origin and would need registerSchemesAsPrivileged
//     to avoid breaking the lookup.

const {app, BrowserWindow, Menu, shell, nativeImage} = require("electron");
const path = require("path");

// --parchment from index.html, so the window doesn't flash white before paint.
const PARCHMENT = "#EDE4D3";

function createWindow(){
  const win = new BrowserWindow({
    // .wrap caps at 760px + 2x16px padding = 792, and the only breakpoint is
    // min-width:700px, so 820 shows the full desktop layout with a thin margin.
    // Wider buys nothing but more parchment.
    width: 820,
    height: 1000,
    minWidth: 380,
    minHeight: 600,
    backgroundColor: PARCHMENT,
    title: "Spellbook",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  win.loadFile(path.join(__dirname, "index.html"));

  // The app has no links today, but if one is ever added it should open in the
  // real browser rather than replacing the spellbook window.
  win.webContents.setWindowOpenHandler(({url}) => {
    shell.openExternal(url);
    return {action: "deny"};
  });
}

function buildMenu(){
  // Electron's default menu carries a full developer submenu. Keep the app menu
  // (so Cmd-Q and Hide behave natively) and Edit (the spell editor and lookup
  // box are text inputs, so clipboard keys have to work), and little else.
  const template = [
    {role: "appMenu"},
    {role: "editMenu"},
    {
      label: "View",
      submenu: [
        {role: "reload"},
        {role: "resetZoom"},
        {role: "zoomIn"},
        {role: "zoomOut"},
        {type: "separator"},
        {role: "togglefullscreen"}
      ]
    },
    {role: "windowMenu"}
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.whenReady().then(() => {
  // A packaged build takes its icon from the app bundle, but `npm start` runs
  // unpackaged and would otherwise show the stock Electron logo in the dock.
  if(process.platform === "darwin" && !app.isPackaged){
    const icon = nativeImage.createFromPath(path.join(__dirname, "build", "icon.png"));
    if(!icon.isEmpty()) app.dock.setIcon(icon);
  }

  buildMenu();
  createWindow();

  // macOS: clicking the dock icon with no windows open reopens one.
  app.on("activate", () => {
    if(BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

// macOS convention: closing the window leaves the app running in the dock.
app.on("window-all-closed", () => {
  if(process.platform !== "darwin") app.quit();
});
