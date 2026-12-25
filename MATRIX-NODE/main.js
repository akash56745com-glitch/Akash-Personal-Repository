const path = require("path");
const { app, BrowserWindow, safeStorage, ipcMain } = require("electron");
const fs = require("fs");
const crypto = require("crypto");

function getDeviceId() {
    const idPath = path.join(app.getPath("userData"), "device-id.txt");

    if (fs.existsSync(idPath)) {
        return fs.readFileSync(idPath, "utf8").trim();
    }

    const deviceId = crypto.randomUUID();

    fs.writeFileSync(idPath, deviceId, "utf8");

    return deviceId;
}

ipcMain.handle("matrix:get-device-info", () => {
    return {
        deviceId: getDeviceId(),
        deviceName: "MATRIX WINDOWS NODE",
        platform: "Windows"
    };
});

ipcMain.handle("matrix:pair-device", async (event, pairingCode) => {
    try {
        if (
            typeof pairingCode !== "string" ||
            !/^[0-9]{6}$/.test(pairingCode)
        ) {
            return {
                success: false,
                message: "Invalid pairing code."
            };
        }

        if (!safeStorage.isEncryptionAvailable()) {
            return {
                success: false,
                message: "Secure storage is unavailable."
            };
        }

        const deviceInfo = {
            deviceId: getDeviceId(),
            deviceName: "MATRIX WINDOWS NODE",
            platform: "Windows"
        };

        const response = await fetch(
            "http://localhost:3000/devices/pairing/verify",
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    pairingCode,
                    ...deviceInfo
                })
            }
        );

        const result = await response.json();

        if (!response.ok || !result.success) {
            return {
                success: false,
                message: result.message || "Pairing failed."
            };
        }

        const encryptedToken = safeStorage.encryptString(
            result.deviceToken
        );

        const tokenPath = path.join(
            app.getPath("userData"),
            "device-token.enc"
        );

        fs.writeFileSync(
            tokenPath,
            encryptedToken.toString("base64")
        );

        return {
            success: true,
            message: "Device paired successfully.",
            device: result.device
        };

    } catch (error) {
        console.error("MATRIX PAIRING ERROR:", error);

        return {
            success: false,
            message: "Unable to connect to MATRIX server."
        };
    }
});

async function sendHeartbeat() {
    try {
        const tokenPath = path.join(
            app.getPath("userData"),
            "device-token.enc"
        );

        if (!fs.existsSync(tokenPath)) {
            console.log("MATRIX NODE: Device not paired.");
            return;
        }

        if (!safeStorage.isEncryptionAvailable()) {
            console.error("MATRIX NODE: Secure storage unavailable.");
            return;
        }

        const encryptedToken = Buffer.from(
            fs.readFileSync(tokenPath, "utf8"),
            "base64"
        );

        const deviceToken = safeStorage.decryptString(encryptedToken);

        const response = await fetch(
            "http://localhost:3000/devices/heartbeat",
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "x-device-token": deviceToken
                },
                body: JSON.stringify({
                    deviceId: getDeviceId()
                })
            }
        );

        const result = await response.json();

        if (response.ok && result.success) {
            console.log("MATRIX NODE: HEARTBEAT SUCCESS — ONLINE");
        } else {
            console.error("MATRIX NODE: HEARTBEAT FAILED:", result.message);
        }

    } catch (error) {
        console.error("MATRIX NODE HEARTBEAT ERROR:", error.message);
    }
}


function createWindow() {
    const win = new BrowserWindow({
        width: 1000,
        height: 700,
        minWidth: 800,
        minHeight: 600,
        title: "M.A.T.R.I.X. NODE",
        backgroundColor: "#020617",
        autoHideMenuBar: true,
        webPreferences: {
            preload: path.join(__dirname, "preload.js"),
            nodeIntegration: false,
            contextIsolation: true
        }
    });

    win.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(`
<!DOCTYPE html>
<html>
<head>
    <title>M.A.T.R.I.X. NODE</title>
    <style>
        * {
            box-sizing: border-box;
        }

        body {
            background: #020617;
            color: #00ffff;
            font-family: Arial, sans-serif;
            text-align: center;
            padding: 60px 20px;
        }

        h1 {
            letter-spacing: 8px;
            text-shadow: 0 0 15px cyan;
        }

        .panel {
            max-width: 450px;
            margin: 35px auto;
            padding: 30px;
            border: 1px solid #0891b2;
            border-radius: 15px;
            background: #0f172a;
        }

        input {
            width: 100%;
            padding: 14px;
            margin: 20px 0;
            background: #020617;
            border: 1px solid cyan;
            border-radius: 8px;
            color: white;
            text-align: center;
            font-size: 22px;
            letter-spacing: 8px;
        }

        button {
            width: 100%;
            padding: 13px;
            background: #0891b2;
            color: white;
            border: none;
            border-radius: 8px;
            font-weight: bold;
            cursor: pointer;
        }

        p {
            color: #94a3b8;
        }

        #status {
            margin-top: 20px;
            font-size: 13px;
        }
    </style>
</head>

<body>

    <h1>M.A.T.R.I.X.</h1>
    <h2>WINDOWS NODE</h2>

    <div class="panel">

        <h3>DEVICE PAIRING</h3>

        <p>Enter your 6-digit MATRIX pairing code.</p>

        <input
            id="pairingCode"
            type="text"
            inputmode="numeric"
            maxlength="6"
            placeholder="000000"
        >

        <button id="pairBtn">PAIR DEVICE</button>

        <p id="status">● WAITING FOR PAIRING</p>

    </div>

    <p>WINDOWS COMPANION INITIALIZED</p>

    <script>
    const pairBtn = document.getElementById("pairBtn");
    const pairingInput = document.getElementById("pairingCode");
    const statusText = document.getElementById("status");

    pairBtn.addEventListener("click", async () => {
        const pairingCode = pairingInput.value.trim();
        console.log("CODE:", JSON.stringify(pairingCode));
console.log("LENGTH:", pairingCode.length);
console.log("VALID:", /^\d{6}$/.test(pairingCode));
        console.log("ENTERED PAIRING CODE:", JSON.stringify(pairingCode));

        if (!/^[0-9]{6}$/.test(pairingCode)) {
            statusText.textContent = "● ENTER A VALID 6-DIGIT CODE";
            return;
        }

        pairBtn.disabled = true;
        pairBtn.textContent = "PAIRING...";
        statusText.textContent = "● CONNECTING TO MATRIX SERVER";

        try {
            const result = await window.matrixNode.pairDevice(pairingCode);

            if (result.success) {
                statusText.textContent = "● DEVICE PAIRED SUCCESSFULLY";
                pairingInput.disabled = true;
                pairBtn.textContent = "PAIRED";
            } else {
                statusText.textContent = "● " + result.message;
                pairBtn.disabled = false;
                pairBtn.textContent = "PAIR DEVICE";
            }

        } catch (error) {
            statusText.textContent = "● PAIRING FAILED";
            pairBtn.disabled = false;
            pairBtn.textContent = "PAIR DEVICE";
        }
    });
</script>

</body>
</html>
`));
    win.webContents.once("did-finish-load", async () => {
        try {
            const info = await win.webContents.executeJavaScript(
                "window.matrixNode.getDeviceInfo()"
            );

            console.log("MATRIX DEVICE INFO:", info);

            win.webContents.executeJavaScript(`
            const deviceInfo = document.createElement("p");
            deviceInfo.style.color = "#22c55e";
            deviceInfo.style.marginTop = "30px";
            deviceInfo.textContent = "DEVICE ID: ${info.deviceId}";
            document.body.appendChild(deviceInfo);
        `);

        } catch (error) {
            console.error("DEVICE INFO ERROR:", error);
        }
    });
}

app.whenReady().then(() => {
    createWindow();

    // Send first heartbeat after startupz
    setTimeout(sendHeartbeat, 3000);

    // Repeat heartbeat every 60 seconds
    setInterval(sendHeartbeat, 60 * 1000);
});