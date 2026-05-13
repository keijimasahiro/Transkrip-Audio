// ── TABS ──────────────────────────────────────────────────────────────
const tabBtns = document.querySelectorAll('.tab-btn');
const tabPanels = document.querySelectorAll('.tab-panel');
const recordBtn = document.getElementById('recordBtn');

tabBtns.forEach(btn => btn.addEventListener('click', () => {
  tabBtns.forEach(b => b.classList.remove('active'));
  tabPanels.forEach(p => p.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById('tab-' + btn.dataset.tab).classList.add('active');
  recordBtn.style.display = btn.dataset.tab === 'mic' ? '' : 'none';
}));

// ── WAVEFORM ──────────────────────────────────────────────────────────
const waveformEl = document.getElementById('waveform');
const bars = [];
for (let i = 0; i < 32; i++) {
  const b = document.createElement('div'); b.className = 'bar';
  waveformEl.appendChild(b); bars.push(b);
}
let waveInterval = null;
function startWave() {
  waveInterval = setInterval(() => bars.forEach(b => {
    b.style.height = (Math.random() < 0.3 ? 6 : Math.floor(Math.random()*34)+6) + 'px';
  }), 100);
}
function stopWave() { clearInterval(waveInterval); bars.forEach(b => b.style.height = '6px'); }

// ── TIMER ─────────────────────────────────────────────────────────────
let timerSec = 0, timerInterval = null;
const timerDisplay = document.getElementById('timerDisplay');
function startTimer() { timerSec = 0; tick(); timerInterval = setInterval(tick, 1000); }
function stopTimer() { clearInterval(timerInterval); }
function tick() { timerSec++; renderTimer(); }
function renderTimer() {
  timerDisplay.textContent = pad(Math.floor(timerSec/60)) + ':' + pad(timerSec%60);
}
function pad(n) { return String(n).padStart(2,'0'); }
function setTimerFromSec(s) { timerSec = Math.round(s); renderTimer(); }

// ── STATS ─────────────────────────────────────────────────────────────
function updateStats() {
  const text = transcriptBox.innerText.trim();
  document.getElementById('wordCount').textContent = text ? text.split(/\s+/).filter(Boolean).length : 0;
  document.getElementById('charCount').textContent = text.length;
}

// ── SPEECH RECOGNITION ────────────────────────────────────────────────
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition = null, isRecording = false, finalText = '';
const micBtn      = document.getElementById('micBtn');
const micWrap     = document.getElementById('micWrap');
const statusDot   = document.getElementById('statusDot');
const statusText  = document.getElementById('statusText');
const transcriptBox = document.getElementById('transcriptBox');
const langSelect  = document.getElementById('langSelect');

if (!SR) {
  document.getElementById('noSupport').style.display = 'block';
  micBtn.disabled = true; recordBtn.disabled = true;
}

function setStatus(msg, type) {
  statusText.textContent = msg;
  statusDot.className = 'dot' + (type ? ' '+type : '');
  statusText.className = type === 'active' ? 'active-text' : '';
}

function renderTranscript(interim) {
  transcriptBox.innerHTML = '';
  transcriptBox.appendChild(document.createTextNode(finalText));
  if (interim) {
    const s = document.createElement('span'); s.className = 'interim';
    s.textContent = interim; transcriptBox.appendChild(s);
  }
  transcriptBox.scrollTop = transcriptBox.scrollHeight;
}

function startRecording() {
  if (!SR) return;
  recognition = new SR();
  recognition.lang = langSelect.value;
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.onstart = () => {
    isRecording = true;
    micBtn.classList.add('active'); micWrap.classList.add('recording');
    recordBtn.textContent = '⏹ Stop'; recordBtn.classList.add('stop');
    setStatus('Merekam...', 'active'); startWave(); startTimer();
  };
  recognition.onresult = e => {
    let interim = '', fp = '';
    for (let i = e.resultIndex; i < e.results.length; i++)
      e.results[i].isFinal ? (fp += e.results[i][0].transcript) : (interim += e.results[i][0].transcript);
    if (fp) finalText += fp + ' ';
    renderTranscript(interim); updateStats();
  };
  recognition.onerror = e => {
    if (e.error === 'no-speech') { setStatus('Tidak ada suara terdeteksi', 'error'); return; }
    setStatus('Error: ' + e.error, 'error');
  };
  recognition.onend = () => { if (isRecording) recognition.start(); };
  recognition.start();
}

function stopRecording() {
  if (recognition) { recognition.onend = null; recognition.stop(); }
  isRecording = false;
  micBtn.classList.remove('active'); micWrap.classList.remove('recording');
  recordBtn.textContent = '▶ Mulai Rekam'; recordBtn.classList.remove('stop');
  setStatus('Rekaman dihentikan', ''); stopWave(); stopTimer();
  renderTranscript('');
}

micBtn.addEventListener('click', () => isRecording ? stopRecording() : startRecording());
recordBtn.addEventListener('click', () => isRecording ? stopRecording() : startRecording());

// ── FILE UPLOAD + WHISPER ─────────────────────────────────────────────
const dropZone     = document.getElementById('dropZone');
const fileInput    = document.getElementById('fileInput');
const audioPlayer  = document.getElementById('audioPlayer');
const audioEl      = document.getElementById('audioEl');
const audioFileName= document.getElementById('audioFileName');
const audioFileSz  = document.getElementById('audioFileSize');
const removeFile   = document.getElementById('removeFile');
const transcribeBtn= document.getElementById('transcribeBtn');
const transProgress= document.getElementById('transcribeProgress');
const progressFill = document.getElementById('progressFill');
const progressLabel= document.getElementById('progressLabel');
const fileInfoBox  = document.getElementById('fileInfoBox');
const apiKeyInput  = document.getElementById('apiKeyInput');

let currentFile = null;

function fmtBytes(b) {
  if (b < 1024) return b + ' B';
  if (b < 1048576) return (b/1024).toFixed(1) + ' KB';
  return (b/1048576).toFixed(1) + ' MB';
}
function showInfo(msg, type) { fileInfoBox.textContent = msg; fileInfoBox.className = 'info-box visible ' + type; }
function hideInfo() { fileInfoBox.className = 'info-box'; }

function loadFile(file) {
  if (!file) return;
  const ok = file.type.startsWith('audio/') || ['video/mp4','video/webm'].includes(file.type);
  if (!ok) { showInfo('❌ Format tidak didukung. Pilih file audio (MP3, WAV, M4A, OGG, dll).', 'error'); return; }
  if (file.size > 25 * 1024 * 1024) { showInfo('❌ File terlalu besar (maks 25 MB untuk Whisper API).', 'error'); return; }
  currentFile = file;
  audioFileName.textContent = file.name;
  audioFileSz.textContent = fmtBytes(file.size) + ' · ' + (file.type || 'audio');
  audioEl.src = URL.createObjectURL(file);
  audioPlayer.classList.add('visible');
  transProgress.classList.remove('visible');
  hideInfo();
}

dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.classList.add('dragover'); });
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
dropZone.addEventListener('drop', e => { e.preventDefault(); dropZone.classList.remove('dragover'); loadFile(e.dataTransfer.files[0]); });
fileInput.addEventListener('change', () => loadFile(fileInput.files[0]));

removeFile.addEventListener('click', () => {
  currentFile = null; audioEl.src = '';
  audioPlayer.classList.remove('visible'); transProgress.classList.remove('visible');
  fileInput.value = ''; hideInfo();
});

function animateBar(from, to, dur) {
  const start = performance.now();
  (function step(now) {
    const p = Math.min((now-start)/dur, 1);
    progressFill.style.width = (from + (to-from)*p) + '%';
    if (p < 1) requestAnimationFrame(step);
  })(performance.now());
}

// ── WHISPER IN-BROWSER ────────────────────────────────────────────────
let whisperPipeline = null;
let whisperLoading = false;

async function getWhisperPipeline(onProgress) {
  if (whisperPipeline) return whisperPipeline;
  if (whisperLoading) return null;
  whisperLoading = true;

  const { pipeline, env } = await import('https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2/dist/transformers.min.js');
  env.allowLocalModels = false;

  whisperPipeline = await pipeline('automatic-speech-recognition', 'Xenova/whisper-tiny', {
    progress_callback: info => {
      if (info.status === 'downloading' && onProgress) {
        const pct = info.total ? Math.round((info.loaded / info.total) * 100) : 0;
        onProgress(`Mengunduh model Whisper... ${pct}%`, pct * 0.6);
      }
    }
  });
  whisperLoading = false;
  return whisperPipeline;
}

async function readAudioBuffer(file) {
  const arrayBuf = await file.arrayBuffer();
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const ctx = new AudioCtx({ sampleRate: 16000 });
  const decoded = await ctx.decodeAudioData(arrayBuf);
  ctx.close();
  // Downmix to mono Float32
  const ch = decoded.getChannelData(0);
  return ch;
}

transcribeBtn.addEventListener('click', async () => {
  if (!currentFile) { showInfo('⚠️ Pilih file audio terlebih dahulu.', 'warning'); return; }

  transcribeBtn.disabled = true;
  transProgress.classList.add('visible');
  progressFill.style.width = '0%';
  hideInfo();

  try {
    progressLabel.textContent = 'Memuat model Whisper...';
    animateBar(0, 10, 600);

    const pipe = await getWhisperPipeline((msg, pct) => {
      progressLabel.textContent = msg;
      progressFill.style.width = Math.max(parseFloat(progressFill.style.width || '0'), pct) + '%';
    });

    progressLabel.textContent = 'Membaca & memproses audio...';
    animateBar(60, 75, 800);

    const audioData = await readAudioBuffer(currentFile);

    progressLabel.textContent = 'Mentranskripsi... (mungkin perlu beberapa menit)';
    animateBar(75, 92, 3000);

    const lang = langSelect.value.split('-')[0];
    const result = await pipe(audioData, {
      language: lang === 'id' ? 'indonesian' : undefined,
      task: 'transcribe',
      chunk_length_s: 30,
      stride_length_s: 5,
    });

    progressFill.style.width = '100%';
    progressLabel.textContent = 'Selesai!';

    setTimeout(() => {
      transProgress.classList.remove('visible');
      finalText = (result.text || '').trim() + ' ';
      renderTranscript('');
      updateStats();
      showInfo('✓ Transkripsi selesai menggunakan Whisper Tiny (in-browser).', 'success');
      transcribeBtn.disabled = false;
    }, 400);

  } catch (err) {
    transProgress.classList.remove('visible');
    showInfo('❌ Gagal: ' + err.message, 'error');
    transcribeBtn.disabled = false;
  }
});

// ── SHARED ACTIONS ────────────────────────────────────────────────────
document.getElementById('copyBtn').addEventListener('click', () => {
  const text = transcriptBox.innerText.trim();
  if (!text) return;
  navigator.clipboard.writeText(text).then(() => {
    const btn = document.getElementById('copyBtn');
    const orig = btn.innerHTML;
    btn.innerHTML = '✓ Tersalin!';
    setTimeout(() => btn.innerHTML = orig, 1800);
  });
});

document.getElementById('clearBtn').addEventListener('click', () => {
  if (isRecording) stopRecording();
  finalText = ''; transcriptBox.innerHTML = '';
  timerSec = 0; renderTimer(); updateStats();
  setStatus('Siap merekam', ''); hideInfo();
});

document.getElementById('downloadBtn').addEventListener('click', () => {
  const text = transcriptBox.innerText.trim();
  if (!text) { alert('Belum ada transkrip untuk diunduh.'); return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], {type:'text/plain;charset=utf-8'}));
  a.download = 'transkrip_' + new Date().toISOString().slice(0,19).replace(/[T:]/g,'-') + '.txt';
  a.click();
});

transcriptBox.addEventListener('input', () => { finalText = transcriptBox.innerText; updateStats(); });
