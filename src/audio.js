// Audio management module
const soundManager = {
    ctx: null,

    init: function () {
        try {
            window.AudioContext = window.AudioContext || window.webkitAudioContext;
            this.ctx = new AudioContext();
        } catch (e) {
            console.warn('Web Audio API non supportée');
        }
    },

    playTone: function (freq, type, duration, vol = 0.1) {
        if (!this.ctx) this.init();
        if (!this.ctx) return;

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = type;
        osc.frequency.setValueAtTime(freq, this.ctx.currentTime);

        gain.gain.setValueAtTime(vol, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + duration);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start();
        osc.stop(this.ctx.currentTime + duration);
    },

    playDoubleUnstack: function (sAct = 'move', mAct = 'move') {
        if (!this.ctx) this.init();
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume();
        }
        this.playSound(sAct || 'move');
        setTimeout(() => {
            this.playSound(mAct || 'move');
        }, 180);
    },

    playSound: function (effectName, opt1, opt2) {
        if (!this.ctx) this.init();
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume();
        }

        switch (effectName) {
            case 'double_unstack':
                this.playDoubleUnstack(opt1, opt2);
                break;
            case 'move':
                this.playTone(300, 'sine', 0.1, 0.1);
                break;
            case 'capture':
                if (this.ctx) {
                    const osc = this.ctx.createOscillator();
                    const gain = this.ctx.createGain();
                    osc.type = 'sawtooth';
                    osc.frequency.setValueAtTime(800, this.ctx.currentTime);
                    osc.frequency.exponentialRampToValueAtTime(100, this.ctx.currentTime + 0.15);
                    gain.gain.setValueAtTime(0.1, this.ctx.currentTime);
                    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.15);
                    osc.connect(gain);
                    gain.connect(this.ctx.destination);
                    osc.start();
                    osc.stop(this.ctx.currentTime + 0.15);
                }
                break;
            case 'exchange':
                if (this.ctx) {
                    const osc = this.ctx.createOscillator();
                    const gain = this.ctx.createGain();
                    osc.frequency.setValueAtTime(400, this.ctx.currentTime);
                    osc.frequency.exponentialRampToValueAtTime(800, this.ctx.currentTime + 0.3);
                    osc.frequency.exponentialRampToValueAtTime(400, this.ctx.currentTime + 0.6);
                    gain.gain.setValueAtTime(0.1, this.ctx.currentTime);
                    gain.gain.linearRampToValueAtTime(0, this.ctx.currentTime + 0.6);
                    osc.connect(gain);
                    gain.connect(this.ctx.destination);
                    osc.start();
                    osc.stop(this.ctx.currentTime + 0.6);
                }
                break;
            case 'cover':
                this.playTone(120, 'triangle', 0.4, 0.15);
                break;
            case 'omni':
            case 'metamorphosis':
                if (this.ctx) {
                    const now = this.ctx.currentTime;
                    // Triolet minéral / cristallin (Ré5 -> Fa#5 -> La5, 160ms) évoquant la mue alchimique de l'imago
                    const notes = [
                        { t: 0.000, f: 587.33, dur: 0.045, vol: 0.10 }, // Ré5
                        { t: 0.045, f: 739.99, dur: 0.045, vol: 0.11 }, // Fa#5
                        { t: 0.095, f: 880.00, dur: 0.070, vol: 0.12 }  // La5
                    ];
                    notes.forEach(n => {
                        const osc = this.ctx.createOscillator();
                        const gain = this.ctx.createGain();
                        osc.type = 'sine';
                        const t0 = now + n.t;
                        osc.frequency.setValueAtTime(n.f, t0);
                        gain.gain.setValueAtTime(n.vol, t0);
                        gain.gain.exponentialRampToValueAtTime(0.001, t0 + n.dur);
                        osc.connect(gain);
                        gain.connect(this.ctx.destination);
                        osc.start(t0);
                        osc.stop(t0 + n.dur);
                    });
                }
                break;
            case 'win':
                this.playTone(440, 'sine', 0.2);
                setTimeout(() => this.playTone(554, 'sine', 0.2), 150);
                setTimeout(() => this.playTone(659, 'sine', 0.4), 300);
                setTimeout(() => this.playTone(880, 'sine', 0.6), 450);
                break;
            case 'lose':
                this.playTone(440, 'sawtooth', 0.3, 0.05);
                setTimeout(() => this.playTone(415, 'sawtooth', 0.3, 0.05), 200);
                setTimeout(() => this.playTone(392, 'sawtooth', 0.8, 0.05), 400);
                break;
            case 'funeral':
                // Une mélopée funèbre en LA mineur
                this.playTone(220, 'sine', 0.8, 0.08); // La2
                setTimeout(() => this.playTone(174.61, 'sine', 0.8, 0.06), 800);  // Fa2
                setTimeout(() => this.playTone(164.81, 'sine', 1.2, 0.05), 1600); // Mi2
                setTimeout(() => this.playTone(110.00, 'sine', 2.0, 0.04), 2400); // La1 (Basse profonde)
                break;
        }
    }
};

window.soundManager = soundManager;
