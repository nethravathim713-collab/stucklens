from flask import Flask, render_template, request, jsonify
from database import (
    init_db,
    create_session,
    add_turn,
    get_session,
    update_session_stage,
    save_mastery_card,
    get_all_mastery_cards,
)
from tutor_service import run_tutor_step

app = Flask(__name__)
init_db()


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/start", methods=["POST"])
def start_session():
    problem_text = request.form.get("problem_text", "").strip()
    language = request.form.get("language", "English").strip()
    learner_level = request.form.get("learner_level", "Beginner").strip()
    image_file = request.files.get("image")

    image_bytes = None
    image_mime = None
    if image_file and image_file.filename:
        image_bytes = image_file.read()
        image_mime = image_file.mimetype or "image/jpeg"

    if not problem_text and not image_bytes:
        return jsonify({"error": "Please enter a problem or upload an image."}), 400

    session_id = create_session(problem_text or "[Image Problem]", language, learner_level)
    if problem_text:
        add_turn(session_id, "learner", "diagnose", problem_text)

    ai_result = run_tutor_step(
        problem_text=problem_text,
        language=language,
        learner_level=learner_level,
        history=[],
        image_bytes=image_bytes,
        image_mime=image_mime,
    )

    stage = ai_result.get("stage", "diagnose")
    reply = ai_result.get("reply", "")
    concept_title = ai_result.get("concept_title", "Core Concept")

    add_turn(session_id, "tutor", stage, reply)
    update_session_stage(session_id, stage, 0)

    return jsonify({
        "session_id": session_id,
        "stage": stage,
        "concept_title": concept_title,
        "reply": reply,
    })


@app.route("/api/reply", methods=["POST"])
def reply_session():
    data = request.get_json()
    session_id = data.get("session_id")
    user_message = data.get("message", "").strip()
    concept_title = data.get("concept_title", "Mastered Concept")

    if not session_id or not user_message:
        return jsonify({"error": "Session ID and message are required."}), 400

    session, history = get_session(session_id)
    if not session:
        return jsonify({"error": "Session not found."}), 404

    current_stage = session["stage"]
    add_turn(session_id, "learner", current_stage, user_message)

    _, updated_history = get_session(session_id)

    ai_result = run_tutor_step(
        problem_text=session["problem_text"],
        language=session["language"],
        learner_level=session["learner_level"],
        history=updated_history,
    )

    new_stage = ai_result.get("stage", "scaffold")
    reply = ai_result.get("reply", "")
    new_title = ai_result.get("concept_title", concept_title)

    add_turn(session_id, "tutor", new_stage, reply)

    is_mastered = 1 if new_stage == "mastered" else 0
    update_session_stage(session_id, new_stage, is_mastered)

    if is_mastered:
        save_mastery_card(
            session_id=session_id,
            concept_title=new_title,
            learner_proof=user_message,
            language=session["language"],
        )

    return jsonify({
        "stage": new_stage,
        "concept_title": new_title,
        "reply": reply,
        "mastered": bool(is_mastered),
    })


@app.route("/api/mastery", methods=["GET"])
def list_mastery():
    return jsonify({"cards": get_all_mastery_cards()})


if __name__ == "__main__":
    app.run(debug=True, port=5000)