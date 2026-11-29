let currentSessionId = null;
let currentConceptTitle = "Core Concept";
let latestTutorReply = "";

const problemImage = document.getElementById("problemImage");
const previewContainer = document.getElementById("previewContainer");
const imagePreview = document.getElementById("imagePreview");
const startBtn = document.getElementById("startBtn");
const chatBox = document.getElementById("chatBox");
const replyForm = document.getElementById("replyForm");
const replyInput = document.getElementById("replyInput");
const sendBtn = document.getElementById("sendBtn");
const speakBtn = document.getElementById("speakBtn");

// Show image preview on upload
problemImage.addEventListener("change", () => {
  const file = problemImage.files[0];
  if (file) {
    imagePreview.src = URL.createObjectURL(file);
    previewContainer.classList.remove("hidden");
  }
});

function updateStageUI(stage) {
  const stages = ["diagnose", "scaffold", "verify", "mastered"];
  stages.forEach((s) => {
    const el = document.getElementById(`badge-${s}`);
    el.classList.remove("active-pill", "mastered-pill");
    if (s === stage) {
      el.classList.add(stage === "mastered" ? "mastered-pill" : "active-pill");
    }
  });
}

function appendMessage(role, text, stage = "") {
  const wrapper = document.createElement("div");
  wrapper.className = role === "learner" ? "flex justify-end" : "flex justify-start";

  const bubble = document.createElement("div");
  bubble.className =
    role === "learner"
      ? "bg-indigo-600 text-white rounded-2xl rounded-br-sm px-4 py-2.5 max-w-md text-sm"
      : "bg-slate-100 text-slate-800 rounded-2xl rounded-bl-sm px-4 py-3 max-w-md text-sm border border-slate-200";

  if (role === "tutor" && stage) {
    const tag = document.createElement("div");
    tag.className = "text-[11px] font-semibold uppercase tracking-wide text-indigo-600 mb-1";
    tag.textContent = `StuckLens • ${stage}`;
    bubble.appendChild(tag);
  }

  const body = document.createElement("p");
  body.className = "whitespace-pre-line leading-relaxed";
  body.textContent = text;
  bubble.appendChild(body);

  wrapper.appendChild(bubble);
  chatBox.appendChild(wrapper);
  chatBox.scrollTop = chatBox.scrollHeight;
}

// Start a new diagnostic tutoring session
startBtn.addEventListener("click", async () => {
  const problemText = document.getElementById("problemText").value.trim();
  const language = document.getElementById("language").value;
  const learnerLevel = document.getElementById("learner_level").value;
  const file = problemImage.files[0];

  if (!problemText && !file) {
    alert("Please paste a problem or upload an image first.");
    return;
  }

  startBtn.disabled = true;
  startBtn.textContent = "Analyzing where you're stuck...";
  chatBox.innerHTML = "";

  const formData = new FormData();
  formData.append("problem_text", problemText);
  formData.append("language", language);
  formData.append("learner_level", learnerLevel);
  if (file) formData.append("image", file);

  try {
    const res = await fetch("/api/start", { method: "POST", body: formData });
    const data = await res.json();

    if (data.error) {
      alert(data.error);
      return;
    }

    currentSessionId = data.session_id;
    currentConceptTitle = data.concept_title;
    latestTutorReply = data.reply;

    if (problemText) appendMessage("learner", problemText);
    appendMessage("tutor", data.reply, data.stage);
    updateStageUI(data.stage);

    replyInput.disabled = false;
    sendBtn.disabled = false;
    replyInput.focus();
  } catch (err) {
    alert("Failed to connect to server.");
  } finally {
    startBtn.disabled = false;
    startBtn.textContent = "Find Where I'm Stuck";
  }
});

// Handle iterative replies until mastery
replyForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const msg = replyInput.value.trim();
  if (!msg || !currentSessionId) return;

  appendMessage("learner", msg);
  replyInput.value = "";
  replyInput.disabled = true;
  sendBtn.disabled = true;

  try {
    const res = await fetch("/api/reply", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        session_id: currentSessionId,
        message: msg,
        concept_title: currentConceptTitle,
      }),
    });
    const data = await res.json();

    latestTutorReply = data.reply;
    appendMessage("tutor", data.reply, data.stage);
    updateStageUI(data.stage);

    if (data.mastered) {
      loadMasteryCards();
    } else {
      replyInput.disabled = false;
      sendBtn.disabled = false;
      replyInput.focus();
    }
  } catch (err) {
    alert("Error sending reply.");
    replyInput.disabled = false;
    sendBtn.disabled = false;
  }
});

// Browser Web Speech API for Read-Aloud
speakBtn.addEventListener("click", () => {
  if (!latestTutorReply || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(latestTutorReply);
  window.speechSynthesis.speak(utterance);
});

// Fetch and display verified mastery cards
async function loadMasteryCards() {
  const res = await fetch("/api/mastery");
  const data = await res.json();
  const list = document.getElementById("masteryList");
  const count = document.getElementById("masteryCount");

  count.textContent = `${data.cards.length} Earned`;
  if (!data.cards.length) return;

  list.innerHTML = data.cards
    .map(
      (c) => `
      <div class="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
        <div class="flex justify-between items-center">
          <span class="font-semibold text-emerald-900">${c.concept_title}</span>
          <span class="text-[11px] text-emerald-700">${c.language}</span>
        </div>
        <p class="text-xs text-emerald-800 mt-1 italic">"${c.learner_proof}"</p>
      </div>`
    )
    .join("");
}

loadMasteryCards();