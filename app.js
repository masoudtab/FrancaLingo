(() => {
  "use strict";

  const app = document.getElementById("app");
  const manifest = window.FRANCALINGO_MANIFEST || null;
  const QUIZ_SIZE = 20;
  const BEST_KEY = "francalingo.bestScores.v1";
  const levelCache = new Map();
  const loadingLevels = new Map();

  const TYPE_LABELS = {
    regle: "Règle",
    application: "Application",
    transformation: "Transformation",
    erreur: "Trouver l'erreur",
    piege: "Piège",
    conjugaison: "Conjugaison",
    usage: "Usage",
  };

  const state = {
    view: "home",
    levelId: null,
    level: null,
    pages: [],
    pageIndex: 0,
    quiz: [],
    quizIndex: 0,
    answers: [],
    result: null,
    bestScores: loadBestScores(),
  };

  let startingLevel = null;
  let viewSeq = 0;

  /* ------------------------------------------------------------------ */
  /* Utilitaires                                                        */
  /* ------------------------------------------------------------------ */

  const ESCAPES = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  };

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ESCAPES[char]);
  }

  function inline(value) {
    return esc(value).replace(/`([^`]+)`/g, "<code>$1</code>");
  }

  function prose(value) {
    return inline(value).replace(/\n/g, "<br>");
  }

  function pad2(value) {
    return String(value).padStart(2, "0");
  }

  function numberFr(value) {
    return Number(value || 0).toLocaleString("fr-FR");
  }

  function shuffle(items) {
    const result = items.slice();
    for (let index = result.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
    }
    return result;
  }

  function prefersReducedMotion() {
    return Boolean(
      window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  }

  function scrollTop() {
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function readyLevels() {
    if (!manifest || !Array.isArray(manifest.levels)) return [];
    return manifest.levels.slice().sort((a, b) => a.level - b.level);
  }

  function levelEntry(id) {
    return readyLevels().find((entry) => entry.id === id) || null;
  }

  function nextLevelEntry(id) {
    const levels = readyLevels();
    const index = levels.findIndex((entry) => entry.id === id);
    return index >= 0 ? levels[index + 1] || null : null;
  }

  function difficultyClass(value) {
    return String(value || "").toLowerCase().replace(/[^a-z0-9-]/g, "");
  }

  function typeLabel(value) {
    return TYPE_LABELS[value] || value || "Question";
  }

  function loadBestScores() {
    try {
      const raw = window.localStorage.getItem(BEST_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  function saveBestScores() {
    try {
      window.localStorage.setItem(BEST_KEY, JSON.stringify(state.bestScores));
    } catch (_) {
      /* file:// contexts may block storage; the session still works. */
    }
  }

  function bestFor(id) {
    const best = state.bestScores[id];
    return best && Number.isFinite(best.correct) && Number.isFinite(best.total)
      ? best
      : null;
  }

  /* ------------------------------------------------------------------ */
  /* Chargement des données                                             */
  /* ------------------------------------------------------------------ */

  function loadLevel(id) {
    if (levelCache.has(id)) return Promise.resolve(levelCache.get(id));
    if (loadingLevels.has(id)) return loadingLevels.get(id);

    const promise = new Promise((resolve, reject) => {
      const existing = window.FRANCALINGO_LEVELS && window.FRANCALINGO_LEVELS[id];
      if (existing) {
        levelCache.set(id, existing);
        resolve(existing);
        return;
      }
      const script = document.createElement("script");
      script.src = `data/${id}.js`;
      script.async = true;
      script.onload = () => {
        const level = window.FRANCALINGO_LEVELS && window.FRANCALINGO_LEVELS[id];
        if (level) {
          levelCache.set(id, level);
          resolve(level);
        } else {
          reject(new Error(`Le fichier data/${id}.js ne contient pas de niveau.`));
        }
      };
      script.onerror = () => reject(new Error(`Impossible de charger data/${id}.js.`));
      document.head.appendChild(script);
    });

    const tracked = promise.finally(() => loadingLevels.delete(id));
    loadingLevels.set(id, tracked);
    return tracked;
  }

  /* ------------------------------------------------------------------ */
  /* En-tête et états d'erreur                                          */
  /* ------------------------------------------------------------------ */

  function renderShellMeta() {
    const meta = document.getElementById("header-meta");
    const footer = document.getElementById("footer-stats");
    if (!manifest) {
      if (meta) meta.textContent = "Cours de grammaire hors ligne";
      return;
    }
    const levelCount = manifest.levelCount || readyLevels().length;
    const questionCount = manifest.totalQuestions || 0;
    if (meta) {
      meta.innerHTML = `
        <span><strong>${levelCount}</strong> niveaux</span>
        <span class="header-dot" aria-hidden="true"></span>
        <span><strong>${numberFr(questionCount)}</strong> questions</span>`;
    }
    if (footer) {
      footer.textContent = `${levelCount} niveaux · ${numberFr(questionCount)} questions`;
    }
  }

  function renderMissingData() {
    app.innerHTML = `
      <section class="empty-view">
        <div class="empty-card">
          <span class="eyebrow">Données absentes</span>
          <h1>Le cours n'a pas pu se charger</h1>
          <p>
            Gardez tout le dossier du site ensemble : <code>index.html</code>,
            <code>styles.css</code>, <code>app.js</code> et le dossier
            <code>data</code>. Si vous avez reçu une archive zip, extrayez-la avant
            d'ouvrir la page.
          </p>
          <p>
            Safari peut bloquer les scripts locaux. Utilisez la version en un seul
            fichier : elle contient tout le cours.
          </p>
          <div class="empty-actions">
            <a class="btn btn-primary" href="Francalingo-offline.html">Ouvrir la version en un fichier</a>
          </div>
        </div>
      </section>`;
  }

  function renderLoadError(entry) {
    app.innerHTML = `
      <section class="empty-view">
        <div class="empty-card">
          <span class="eyebrow">Niveau indisponible</span>
          <h1>${esc(entry ? entry.title : "Niveau")}</h1>
          <p>
            Les données de ce niveau ne se sont pas chargées. Le dossier
            <code>data</code> est peut-être incomplet, ou votre navigateur bloque
            les scripts locaux.
          </p>
          <p>
            Ouvrez plutôt <code>Francalingo-offline.html</code> : c'est un seul
            fichier avec toutes les données intégrées.
          </p>
          <div class="empty-actions">
            <a class="btn btn-primary" href="Francalingo-offline.html">Ouvrir la version en un fichier</a>
            <button type="button" class="btn btn-ghost" data-action="home">Tous les niveaux</button>
          </div>
        </div>
      </section>`;
  }

  function renderLoading(entry) {
    app.innerHTML = `
      <section class="loading-view" aria-live="polite">
        <div class="spinner" aria-hidden="true"></div>
        <p>Chargement de <strong>${esc(entry ? entry.title : "le niveau")}</strong>…</p>
      </section>`;
  }

  /* ------------------------------------------------------------------ */
  /* Accueil                                                            */
  /* ------------------------------------------------------------------ */

  const GROUPS = [
    {
      key: "A1",
      title: "A1 — Découverte",
      blurb: "Les bases : articles, présent, phrases simples.",
    },
    {
      key: "A2",
      title: "A2 — Consolidation",
      blurb: "Temps du passé, pronoms et vie quotidienne.",
    },
    {
      key: "B1",
      title: "B1 — Approfondissement",
      blurb: "Subjonctif, discours indirect et nuances.",
    },
    {
      key: "B2",
      title: "B2 — Maîtrise",
      blurb: "Hypothèses, accords complexes et pièges de style.",
    },
    {
      key: "C1",
      title: "C1 — Perfectionnement",
      blurb: "Temps littéraires, style indirect libre et nuances de style.",
    },
  ];

  function renderHome() {
    viewSeq += 1;
    state.view = "home";
    state.levelId = null;
    state.level = null;
    state.result = null;
    document.title = "Françalingo — La grammaire française, niveau par niveau";

    const levels = readyLevels();
    if (!levels.length) {
      renderMissingData();
      return;
    }
    const first = levels[0];

    const groups = GROUPS.map((group) => {
      const items = levels.filter((entry) => entry.difficulty === group.key);
      if (!items.length) return "";
      return `
        <div class="level-group">
          <div class="group-head">
            <h3>${esc(group.title)}</h3>
            <span>${items.length} niveaux · ${esc(group.blurb)}</span>
          </div>
          <div class="level-grid">
            ${items.map(renderLevelCard).join("")}
          </div>
        </div>`;
    }).join("");

    app.innerHTML = `
      <section class="home-hero">
        <div class="hero-copy">
          <span class="eyebrow">Un cours complet, hors ligne</span>
          <h1>Apprenez la grammaire française, niveau par niveau.</h1>
          <p class="hero-lead">
            Lisez une leçon courte et illustrée. Puis consolidez avec 20 questions
            tirées au hasard. Chaque niveau reste sur un seul point de grammaire,
            avec des pièges pour vraiment progresser.
          </p>
          <div class="hero-actions">
            <button type="button" class="btn btn-primary" data-action="start-level" data-level-id="${esc(
              first.id
            )}">
              Commencer le niveau ${pad2(first.level)} <span aria-hidden="true">→</span>
            </button>
            <button type="button" class="btn btn-ghost" data-action="scroll-levels">
              Parcourir les ${levels.length} niveaux
            </button>
          </div>
          <div class="hero-stats">
            <span><strong>${levels.length}</strong> niveaux</span>
            <span><strong>${numberFr(manifest.totalQuestions || 0)}</strong> questions</span>
            <span><strong>${QUIZ_SIZE}</strong> par séance</span>
          </div>
        </div>
        <aside class="hero-card" aria-label="Comment se déroule un niveau">
          <div class="hero-card-head">
            <span>Votre séance</span>
            <span class="live-dot" aria-hidden="true"></span>
          </div>
          <ol class="session-steps">
            <li>
              <span class="step-num">1</span>
              <span class="step-copy"><strong>Apprenez la règle</strong><span>Une leçon avec des exemples commentés.</span></span>
            </li>
            <li>
              <span class="step-num">2</span>
              <span class="step-copy"><strong>Répondez à 20 questions</strong><span>Un tirage aléatoire parmi les 60 du niveau.</span></span>
            </li>
            <li>
              <span class="step-num">3</span>
              <span class="step-copy"><strong>Consultez votre score</strong><span>Correction immédiate et niveau suivant.</span></span>
            </li>
          </ol>
          <div class="hero-card-foot">
            <span class="mini-track" aria-hidden="true"><span style="width: 42%"></span></span>
            <span>Leçon → Quiz → Résultat</span>
          </div>
        </aside>
      </section>

      <section class="levels-section" id="levels">
        <div class="section-head">
          <div>
            <span class="eyebrow">Programme</span>
            <h2>Choisissez un niveau</h2>
          </div>
          <p>Les niveaux s'enchaînent, mais chacun peut se pratiquer seul.</p>
        </div>
        ${groups}
      </section>`;
    scrollTop();
  }

  function renderLevelCard(entry) {
    const best = bestFor(entry.id);
    return `
      <button type="button" class="level-card diff-${difficultyClass(entry.difficulty)}"
        data-action="start-level" data-level-id="${esc(entry.id)}">
        <span class="level-card-top">
          <span class="level-number">${pad2(entry.level)}</span>
          <span class="difficulty-pill">${esc(entry.difficulty)}</span>
        </span>
        <span class="level-card-title">${esc(entry.title)}</span>
        <span class="level-card-summary">${esc(entry.summary || "")}</span>
        <span class="level-card-foot">
          <span>${entry.questionCount} questions</span>
          ${
            best
              ? `<span class="best-badge">Record ${best.correct}/${best.total}</span>`
              : `<span class="start-hint">Commencer <span aria-hidden="true">→</span></span>`
          }
        </span>
      </button>`;
  }

  /* ------------------------------------------------------------------ */
  /* Leçon                                                              */
  /* ------------------------------------------------------------------ */

  function buildTutorialPages(level) {
    const intro = level.introduction || {};
    const pages = [{ kind: "overview" }];
    (intro.concepts || []).forEach((concept, index) => {
      pages.push({ kind: "concept", concept, index });
    });
    if (Array.isArray(intro.pitfalls) && intro.pitfalls.length) {
      pages.push({ kind: "pitfalls" });
    }
    return pages;
  }

  async function startLevel(id) {
    const entry = levelEntry(id);
    if (!entry || startingLevel) return;
    startingLevel = id;
    const seq = ++viewSeq;
    renderLoading(entry);
    try {
      const level = await loadLevel(id);
      if (seq !== viewSeq) return;
      state.levelId = id;
      state.level = level;
      state.pages = buildTutorialPages(level);
      state.pageIndex = 0;
      state.view = "tutorial";
      state.result = null;
      document.title = `${level.title} · Françalingo`;
      render();
    } catch (error) {
      if (seq === viewSeq) renderLoadError(entry);
    } finally {
      startingLevel = null;
    }
  }

  function advanceTutorial(delta) {
    const nextIndex = state.pageIndex + delta;
    if (nextIndex < 0) return;
    if (nextIndex >= state.pages.length) {
      startQuiz();
      return;
    }
    state.pageIndex = nextIndex;
    render();
    scrollTop();
  }

  function renderExample(example, index) {
    const resultBlock = example.result
      ? `<div class="result-block">
           <span class="block-label">Résultat</span>
           <pre>${esc(example.result)}</pre>
         </div>`
      : "";
    return `
      <article class="example">
        <div class="example-head">
          <span class="example-label">Exemple ${index + 1}</span>
        </div>
        <div class="language-example">${prose(example.text)}</div>
        ${example.note ? `<p class="example-note">${prose(example.note)}</p>` : ""}
        ${resultBlock}
      </article>`;
  }

  function renderTutorial() {
    const level = state.level;
    const pages = state.pages;
    if (!level || !pages.length) {
      renderHome();
      return;
    }
    const page = pages[state.pageIndex];
    const isLast = state.pageIndex === pages.length - 1;
    const progress = ((state.pageIndex + 1) / pages.length) * 100;
    const intro = level.introduction || {};

    let body = "";
    if (page.kind === "overview") {
      body = `
        <header class="tutorial-page-head">
          <span class="eyebrow">Niveau ${pad2(level.level)} · ${esc(level.difficulty)}</span>
          <h1>${esc(level.title)}</h1>
          <p class="tutorial-lead">${prose(intro.overview)}</p>
          <div class="fact-row">
            <span class="fact"><strong>${(intro.concepts || []).length}</strong> étapes de leçon</span>
            <span class="fact"><strong>${(intro.pitfalls || []).length}</strong> pièges</span>
            <span class="fact"><strong>${QUIZ_SIZE}</strong> questions de quiz</span>
          </div>
        </header>`;
    } else if (page.kind === "concept") {
      const concept = page.concept;
      const points = (concept.points || [])
        .map(
          (point, index) => `
        <section class="lesson-point">
          <p class="tutorial-lead">${prose(point.explanation)}</p>
          <div class="example-list">${renderExample(point.example, index)}</div>
        </section>`
        )
        .join("");

      body = `
        <header class="tutorial-page-head">
          <span class="eyebrow">Étape ${page.index + 1} sur ${(intro.concepts || []).length}</span>
          <h2>${esc(concept.name)}</h2>
        </header>
        <div class="lesson-points">${points}</div>`;
    } else {
      body = `
        <header class="tutorial-page-head">
          <span class="eyebrow">Avant de vous entraîner</span>
          <h2>Les pièges à éviter</h2>
        </header>
        <ul class="pitfall-list">
          ${(intro.pitfalls || []).map((pitfall) => `<li>${prose(pitfall)}</li>`).join("")}
        </ul>
        <div class="quiz-callout">
          <strong>Prêt pour le quiz ?</strong>
          <span>Les ${QUIZ_SIZE} prochaines questions sont tirées au hasard parmi les ${level.questions.length} de ce niveau.</span>
        </div>`;
    }

    app.innerHTML = `
      <section class="tutorial-view">
        <div class="tutorial-topbar">
          <button type="button" class="btn btn-ghost btn-small" data-action="home">← Tous les niveaux</button>
          <div class="tutorial-topbar-actions">
            <div class="tutorial-status">
              <span>Niveau ${pad2(level.level)}</span>
              <span class="header-dot" aria-hidden="true"></span>
              <strong>${state.pageIndex + 1} / ${pages.length}</strong>
            </div>
            <button type="button" class="btn btn-ghost btn-small" data-action="skip-quiz">
              Passer aux questions <span aria-hidden="true">→</span>
            </button>
          </div>
        </div>
        <div class="progress-track" aria-hidden="true"><span style="width: ${progress}%"></span></div>
        <article class="tutorial-card">
          ${body}
        </article>
        <nav class="tutorial-nav" aria-label="Pages de la leçon">
          <button type="button" class="btn btn-ghost" data-action="tutorial-back" ${
            state.pageIndex === 0 ? "disabled" : ""
          }>← Précédent</button>
          <span class="nav-step">Étape ${state.pageIndex + 1} sur ${pages.length}</span>
          <button type="button" class="btn btn-primary" data-action="tutorial-next">
            ${isLast ? `Commencer le quiz de ${QUIZ_SIZE} questions` : "Suivant"}
            <span aria-hidden="true">→</span>
          </button>
        </nav>
      </section>`;
    document.title = `${level.title} · Leçon · Françalingo`;
  }

  /* ------------------------------------------------------------------ */
  /* Quiz                                                               */
  /* ------------------------------------------------------------------ */

  function startQuiz() {
    const level = state.level;
    if (!level || !Array.isArray(level.questions) || !level.questions.length) return;
    const chosen = shuffle(level.questions).slice(
      0,
      Math.min(QUIZ_SIZE, level.questions.length)
    );
    state.quiz = chosen.map((question) => ({
      question,
      options: shuffle(question.options || []),
    }));
    state.quizIndex = 0;
    state.answers = [];
    state.result = null;
    state.view = "quiz";
    document.title = `Quiz · ${level.title} · Françalingo`;
    render();
    scrollTop();
  }

  function currentQuizEntry() {
    return state.quiz[state.quizIndex] || null;
  }

  function currentAnswer() {
    return state.answers[state.quizIndex] || null;
  }

  function quizScore() {
    return state.answers.reduce(
      (total, answer) => total + (answer && answer.correct ? 1 : 0),
      0
    );
  }

  function answerQuestion(optionId) {
    const entry = currentQuizEntry();
    if (!entry || currentAnswer()) return;
    const question = entry.question;
    const correct = optionId === question.correctOptionId;
    state.answers[state.quizIndex] = {
      questionId: question.id,
      selectedId: optionId,
      correct,
    };
    render();
    requestAnimationFrame(() => {
      const feedback = app.querySelector(".feedback");
      if (feedback) {
        feedback.scrollIntoView({
          behavior: prefersReducedMotion() ? "auto" : "smooth",
          block: "nearest",
        });
      }
      const next = app.querySelector('[data-action="next-question"]');
      if (next) next.focus({ preventScroll: true });
    });
  }

  function nextQuestion() {
    if (!currentAnswer()) return;
    if (state.quizIndex + 1 < state.quiz.length) {
      state.quizIndex += 1;
      render();
      scrollTop();
    } else {
      finishQuiz();
    }
  }

  function renderContext(context) {
    if (!Array.isArray(context) || !context.length) return "";
    return `<div class="context-blocks">${context
      .map((block) => {
        const label = block.label
          ? `<span class="block-label">${esc(block.label)}</span>`
          : "";
        if (block.kind === "text") {
          return `<div class="context-block context-text">${label}<p>${prose(
            block.text
          )}</p></div>`;
        }
        if (block.kind === "quote") {
          return `<blockquote class="context-block context-quote">${label}<p>${prose(
            block.text
          )}</p></blockquote>`;
        }
        if (block.kind === "code") {
          return `<div class="context-block context-code">${label}<pre class="code-block"><code>${esc(
            block.text
          )}</code></pre></div>`;
        }
        if (block.kind === "table") {
          const columns = block.columns || [];
          const rows = block.rows || [];
          const headers = columns
            .map((column) => `<th>${esc(column.name)}</th>`)
            .join("");
          const body = rows
            .map(
              (row) =>
                `<tr>${row
                  .map((cell) => `<td>${cell === null ? '<span class="null">—</span>' : esc(cell)}</td>`)
                  .join("")}</tr>`
            )
            .join("");
          return `<div class="context-block context-table">${label}
            <div class="table-scroll"><table>
              <thead><tr>${headers}</tr></thead>
              <tbody>${body}</tbody>
            </table></div>
          </div>`;
        }
        return "";
      })
      .join("")}</div>`;
  }

  function renderQuiz() {
    const entry = currentQuizEntry();
    if (!entry) {
      finishQuiz();
      return;
    }
    const level = state.level;
    const question = entry.question;
    const answer = currentAnswer();
    const answered = Boolean(answer);
    const score = quizScore();
    const total = state.quiz.length;
    const isLast = state.quizIndex === total - 1;
    const progress = ((state.quizIndex + (answered ? 1 : 0)) / total) * 100;
    const letters = ["A", "B", "C", "D", "E", "F"];

    const options = entry.options
      .map((option, index) => {
        const isCorrect = answered && option.id === question.correctOptionId;
        const isSelectedWrong =
          answered &&
          option.id === answer.selectedId &&
          option.id !== question.correctOptionId;
        const classes = ["answer-option"];
        if (isCorrect) classes.push("is-correct");
        if (isSelectedWrong) classes.push("is-incorrect");
        if (answered && !isCorrect && !isSelectedWrong) classes.push("is-dimmed");
        const badge = isCorrect
          ? '<span class="option-badge is-correct">Bonne réponse</span>'
          : isSelectedWrong
            ? '<span class="option-badge is-wrong">Votre réponse</span>'
            : "";
        return `<button type="button" class="${classes.join(" ")}"
            data-action="answer" data-option-id="${esc(option.id)}"
            ${answered ? "disabled" : ""}>
            <span class="answer-letter">${letters[index] || index + 1}</span>
            <span class="answer-text ${option.text.includes("\n") ? "is-multiline" : ""}">${inline(
              option.text
            )}</span>
            ${badge}
          </button>`;
      })
      .join("");

    const correctOption =
      question.options.find((option) => option.id === question.correctOptionId) || null;

    const feedback = answered
      ? `<section class="feedback ${answer.correct ? "is-correct" : "is-wrong"}"
            role="status" aria-live="polite" tabindex="-1">
          <div class="feedback-head">
            <span class="feedback-icon" aria-hidden="true">${
              answer.correct ? "✓" : "×"
            }</span>
            <div>
              <strong>${answer.correct ? "Bonne réponse !" : "Pas tout à fait"}</strong>
            </div>
          </div>
          <div class="feedback-answer">
            <span class="block-label">Réponse correcte</span>
            <div class="answer-preview">${inline(correctOption ? correctOption.text : "")}</div>
          </div>
          <div class="feedback-why">
            <span class="block-label">Pourquoi</span>
            <p>${prose(question.explanation)}</p>
          </div>
          <button type="button" class="btn btn-primary feedback-next" data-action="next-question">
            ${isLast ? "Voir les résultats" : "Question suivante"} <span aria-hidden="true">→</span>
          </button>
        </section>`
      : `<p class="answer-hint">Choisissez une réponse — ou appuyez sur A–D.</p>`;

    app.innerHTML = `
      <section class="quiz-view">
        <div class="quiz-topbar">
          <button type="button" class="btn btn-ghost btn-small" data-action="home">← Tous les niveaux</button>
          <div class="quiz-level-label">
            <span>Niveau ${pad2(level.level)}</span>
            <strong>${esc(level.title)}</strong>
          </div>
          <div class="quiz-counters">
            <span class="counter-pill">Question <strong>${state.quizIndex + 1}</strong> / ${total}</span>
            <span class="counter-pill is-score">✓ <strong>${score}</strong> bonnes réponses</span>
          </div>
        </div>
        <div class="progress-track" aria-hidden="true"><span style="width: ${progress}%"></span></div>
        <article class="quiz-card ${answered ? "" : "is-entering"}">
          <div class="quiz-card-head">
            <span class="type-pill type-${esc(question.type)}">${esc(typeLabel(question.type))}</span>
            <span class="quiz-position">${state.quizIndex + 1} sur ${total}</span>
          </div>
          <h1 class="quiz-prompt">${prose(question.prompt)}</h1>
          ${renderContext(question.context)}
          <div class="answer-list" role="group" aria-label="Choix de réponse">
            ${options}
          </div>
          ${feedback}
        </article>
      </section>`;
    document.title = `Question ${state.quizIndex + 1} · ${level.title} · Françalingo`;
  }

  /* ------------------------------------------------------------------ */
  /* Résultats                                                          */
  /* ------------------------------------------------------------------ */

  function finishQuiz() {
    const level = state.level;
    const total = state.quiz.length;
    const score = quizScore();
    const previous = bestFor(level.id);
    const isNewBest = !previous || score > previous.correct;
    if (isNewBest) {
      state.bestScores[level.id] = { correct: score, total };
      saveBestScores();
    }
    state.result = {
      score,
      total,
      percent: total ? Math.round((score / total) * 100) : 0,
      isNewBest,
      previous,
      next: nextLevelEntry(level.id),
    };
    state.view = "result";
    document.title = `Résultat · ${level.title} · Françalingo`;
    render();
    scrollTop();
  }

  function resultMessage(percent, score, total) {
    if (score === total && total > 0) {
      return "Score parfait. Vous maîtrisez ce niveau.";
    }
    if (percent >= 90) return "Excellent. Vous êtes prêt pour le niveau suivant.";
    if (percent >= 70) return "Bon travail. Une relecture des points manqués suffira.";
    if (percent >= 50) return "Bon début. Relisez la leçon et refaites une séance.";
    return "Continuez. La leçon est courte, et une nouvelle séance sera plus facile.";
  }

  function renderResult() {
    const level = state.level;
    const result = state.result;
    if (!level || !result) {
      renderHome();
      return;
    }
    const best = bestFor(level.id);
    const next = result.next;
    const isFinalLevel = !next;

    app.innerHTML = `
      <section class="result-view">
        <div class="result-card">
          <span class="eyebrow">Niveau ${pad2(level.level)} terminé</span>
          <h1>${esc(level.title)}</h1>

          <div class="score-ring" style="--score: ${result.percent}" role="img"
            aria-label="${result.score} sur ${result.total} bonnes réponses, ${result.percent} pour cent">
            <div class="score-ring-inner">
              <strong>${result.score}</strong>
              <span>/ ${result.total}</span>
            </div>
          </div>

          <p class="result-message">${resultMessage(result.percent, result.score, result.total)}</p>

          <div class="result-stats">
            <span><strong>${result.score}</strong> bonnes réponses</span>
            <span><strong>${result.total - result.score}</strong> erreurs</span>
            <span><strong>${result.percent} %</strong> de réussite</span>
          </div>

          ${
            result.isNewBest
              ? '<span class="new-best">★ Nouveau record personnel</span>'
              : best
                ? `<span class="best-note">Record personnel : ${best.correct}/${best.total}</span>`
                : ""
          }

          <div class="result-divider" aria-hidden="true"></div>

          ${
            isFinalLevel
              ? `<div class="next-level-block">
                   <span class="block-label">Cours terminé</span>
                   <h2>Vous avez terminé le dernier niveau.</h2>
                   <p>C'est la fin des ${readyLevels().length} niveaux. Vous pouvez revenir à tout moment sur un niveau.</p>
                   <div class="result-actions">
                     <button type="button" class="btn btn-primary" data-action="home">Tous les niveaux</button>
                     <button type="button" class="btn btn-ghost" data-action="retry-quiz">Refaire ce quiz</button>
                     <button type="button" class="btn btn-ghost" data-action="restart-tutorial">Revoir la leçon</button>
                   </div>
                 </div>`
              : `<div class="next-level-block">
                   <span class="block-label">Et maintenant ?</span>
                   <h2>Prêt pour le niveau ${pad2(next.level)} ?</h2>
                   <p><strong>${esc(next.title)}</strong> prolonge ce que vous venez de travailler.</p>
                   <div class="result-actions">
                     <button type="button" class="btn btn-primary" data-action="start-level"
                       data-level-id="${esc(next.id)}">
                       Commencer le niveau ${pad2(next.level)} <span aria-hidden="true">→</span>
                     </button>
                     <button type="button" class="btn btn-ghost" data-action="retry-quiz">Refaire ce quiz</button>
                     <button type="button" class="btn btn-ghost" data-action="restart-tutorial">Revoir la leçon</button>
                     <button type="button" class="btn btn-ghost" data-action="home">Tous les niveaux</button>
                   </div>
                 </div>`
          }
        </div>
      </section>`;
  }

  /* ------------------------------------------------------------------ */
  /* Navigation et événements                                           */
  /* ------------------------------------------------------------------ */

  function render() {
    if (state.view === "home") renderHome();
    else if (state.view === "tutorial") renderTutorial();
    else if (state.view === "quiz") renderQuiz();
    else if (state.view === "result") renderResult();
    else renderHome();
  }

  function restartTutorial() {
    if (!state.level) return;
    state.view = "tutorial";
    state.pageIndex = 0;
    state.pages = buildTutorialPages(state.level);
    render();
    scrollTop();
  }

  document.addEventListener("click", (event) => {
    const trigger = event.target.closest("[data-action]");
    if (!trigger) return;
    const action = trigger.dataset.action;

    if (action === "home") {
      renderHome();
      return;
    }
    if (action === "scroll-levels") {
      const levels = document.getElementById("levels");
      if (levels) levels.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth" });
      return;
    }
    if (action === "start-level") {
      startLevel(trigger.dataset.levelId);
      return;
    }
    if (action === "tutorial-next") {
      advanceTutorial(1);
      return;
    }
    if (action === "tutorial-back") {
      advanceTutorial(-1);
      return;
    }
    if (action === "skip-quiz") {
      startQuiz();
      return;
    }
    if (action === "answer") {
      answerQuestion(trigger.dataset.optionId);
      return;
    }
    if (action === "next-question") {
      nextQuestion();
      return;
    }
    if (action === "retry-quiz") {
      startQuiz();
      return;
    }
    if (action === "restart-tutorial") {
      restartTutorial();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (state.view !== "quiz") return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const entry = currentQuizEntry();
    if (!entry) return;

    if (!currentAnswer()) {
      const key = event.key.toLowerCase();
      let index = -1;
      if (key >= "1" && key <= "4") index = Number(key) - 1;
      else if (key >= "a" && key <= "d") index = key.charCodeAt(0) - 97;
      if (index >= 0 && index < entry.options.length) {
        event.preventDefault();
        answerQuestion(entry.options[index].id);
      }
      return;
    }

    if (event.key === "Enter" && !event.target.closest("button")) {
      event.preventDefault();
      nextQuestion();
    }
  });

  /* ------------------------------------------------------------------ */

  renderShellMeta();
  if (!manifest || !Array.isArray(manifest.levels) || !manifest.levels.length) {
    renderMissingData();
  } else {
    renderHome();
  }
})();
