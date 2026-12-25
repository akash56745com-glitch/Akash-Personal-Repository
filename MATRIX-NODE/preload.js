const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("matrixNode", {
    getAppInfo: () => ({
        name: "M.A.T.R.I.X. NODE",
        version: "1.0.0",
        platform: process.platform
    }),

    getDeviceInfo: () =>
        ipcRenderer.invoke("matrix:get-device-info"),

    pairDevice: (pairingCode) =>
        ipcRenderer.invoke("matrix:pair-device", pairingCode)
});