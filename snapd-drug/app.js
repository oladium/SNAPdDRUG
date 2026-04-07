document.addEventListener('DOMContentLoaded', () => {
    // State management
    let medications = JSON.parse(localStorage.getItem('snapd_meds') || '[]');
    let currentAlarmMed = null;
    let alarmInterval = null;

    // DOM Elements
    const landing = document.getElementById('landing');
    const mainApp = document.getElementById('main-app');
    const startBtn = document.getElementById('start-app');
    const medForm = document.getElementById('med-form');
    const medList = document.getElementById('med-list');
    const currentTimeEl = document.getElementById('current-time');
    const alarmOverlay = document.getElementById('alarm-overlay');
    const alarmAudio = document.getElementById('alarm-audio');
    const webcam = document.getElementById('webcam');
    const captureBtn = document.getElementById('capture-verification');

    // Initialize UI
    syncUI();
    startTime();

    function syncUI() {
        updateMedList();
        updateLogList();
    }

    // Start App Transition
    startBtn.addEventListener('click', () => {
        landing.style.opacity = '0';
        setTimeout(() => {
            landing.style.display = 'none';
            mainApp.style.display = 'block';
            setTimeout(() => mainApp.style.opacity = '1', 50);
            
            // Request camera permission early for smoother alarm experience
            navigator.mediaDevices.getUserMedia({ video: true })
                .then(stream => stream.getTracks().forEach(track => track.stop()))
                .catch(err => console.log("Camera pre-check failed", err));
        }, 1000);
    });

    // Time Clock
    function startTime() {
        setInterval(() => {
            const now = new Date();
            const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
            currentTimeEl.textContent = timeStr;
            checkAlarms(now);
        }, 1000);
    }

    // Add Medication
    medForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const name = document.getElementById('drug-name').value;
        const time = document.getElementById('drug-time').value;
        const dosage = document.getElementById('drug-dosage').value;

        const newMed = {
            id: Date.now(),
            name,
            time,
            dosage,
            lastTaken: null,
            active: true
        };

        medications.push(newMed);
        saveMeds();
        updateMedList();
        medForm.reset();
        
        // Show success visual feedback
        const btn = medForm.querySelector('button');
        const originalText = btn.innerText;
        btn.innerText = "LOCKED IN";
        btn.style.background = "#4CAF50";
        setTimeout(() => {
            btn.innerText = originalText;
            btn.style.background = "";
        }, 2000);
    });

    // Check Alarms
    function checkAlarms(now) {
        const currentHourMin = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
        
        medications.forEach(med => {
            // Trigger alarm if time matches and wasn't taken today
            if (med.active && med.time === currentHourMin) {
                const today = now.toLocaleDateString();
                if (med.lastTaken !== today) {
                    triggerAlarm(med);
                }
            }
        });
    }

    // Trigger Alarm
    function triggerAlarm(med) {
        if (currentAlarmMed) return; // Already alarming
        
        currentAlarmMed = med;
        alarmOverlay.style.display = 'flex';
        alarmAudio.play().catch(e => console.log("Audio play blocked", e));
        
        // Populate alarm details
        document.getElementById('alarm-med-name').textContent = med.name;
        document.getElementById('alarm-med-dosage').textContent = med.dosage;

        // Initialize Camera
        navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
            .then(stream => {
                webcam.srcObject = stream;
            })
            .catch(err => {
                console.error("Webcam error:", err);
                alert("Camera Access is REQUIRED to dismiss this alarm.");
            });
    }

    // Capture Verification
    captureBtn.addEventListener('click', () => {
        // Simple verification simulation
        // In a real app, we'd use a vision model to verify pill on palm
        
        if (!currentAlarmMed) return;

        const flash = document.createElement('div');
        flash.style.position = 'fixed';
        flash.style.top = '0'; flash.style.left = '0';
        flash.style.width = '100vw'; flash.style.height = '100vh';
        flash.style.background = 'white';
        flash.style.zIndex = '10000';
        document.body.appendChild(flash);

        setTimeout(() => {
            flash.remove();
            dismissAlarm();
        }, 100);
    });

    function dismissAlarm() {
        // Update state
        const medIndex = medications.findIndex(m => m.id === currentAlarmMed.id);
        if (medIndex !== -1) {
            medications[medIndex].lastTaken = new Date().toLocaleDateString();
            saveMeds();
        }

        // Stop Alarm
        alarmAudio.pause();
        alarmAudio.currentTime = 0;
        alarmOverlay.style.display = 'none';
        
        // Stop Camera
        const stream = webcam.srcObject;
        if (stream) {
            stream.getTracks().forEach(track => track.stop());
        }

        currentAlarmMed = null;
        syncUI();
    }

    // Update UI List
    function updateMedList() {
        if (medications.length === 0) {
            medList.innerHTML = '<p style="text-align: center; color: var(--text-secondary); padding: 2rem;">No schedules locked. Add your first medication to begin monitoring.</p>';
            return;
        }

        medList.innerHTML = medications.map(med => {
            const isTaken = med.lastTaken === new Date().toLocaleDateString();
            return `
                <div class="pill-item" style="opacity: ${isTaken ? '0.6' : '1'}; border-left: 5px solid ${isTaken ? '#4CAF50' : 'var(--primary)'}">
                    <div class="pill-info">
                        <h3>${med.name}</h3>
                        <p>${med.dosage}</p>
                        ${isTaken ? '<p style="color: #4CAF50; font-weight: 700;">✓ VERIFIED TAKEN TODAY</p>' : '<p style="color: var(--error);">WATCHING FOR SCHEDULE</p>'}
                    </div>
                    <div class="time-badge">
                        ${med.time}
                    </div>
                    <button onclick="window.removeMed(${med.id})" style="background:none; border:none; color:var(--text-secondary); cursor:pointer; font-size:0.8rem;">Remove</button>
                </div>
            `;
        }).join('');
    }

    // Adherence logs
    function updateLogList() {
        const logList = document.getElementById('log-list');
        const takenMeds = medications.filter(m => m.lastTaken);
        
        if (takenMeds.length === 0) {
            logList.innerHTML = '<p style="text-align: center; color: var(--text-secondary); opacity: 0.5; padding: 2rem;">No verified adherence records yet.</p>';
            return;
        }

        logList.innerHTML = takenMeds.map(med => `
            <div class="pill-item" style="border-left: 5px solid #4CAF50; background: rgba(76, 175, 80, 0.05); margin-bottom: 0.5rem; padding: 1rem;">
                <div class="pill-info">
                    <h3 style="color: #2E7D32; font-size: 1rem;">${med.name}</h3>
                    <p style="font-size: 0.8rem;">Last Verified: ${med.lastTaken} at ${med.time}</p>
                </div>
                <div style="font-weight: 800; color: #4CAF50; font-size: 0.7rem;">✓ COMPLIANT</div>
            </div>
        `).join('');
    }

    // Utility
    function saveMeds() {
        localStorage.setItem('snapd_meds', JSON.stringify(medications));
    }

    window.removeMed = (id) => {
        if(confirm("Unlock and delete this schedule?")) {
            medications = medications.filter(m => m.id !== id);
            saveMeds();
            updateMedList();
        }
    };
});
