/* ==========================================================
   game.js — 《最后 7 秒：假拆大师》核心心理博弈引擎
   ========================================================== */

(() => {
  const STORAGE_KEY = "valo_fake_defuse_save_v1";

  // 持久进度
  const save = loadSave();

  // 当前对局状态
  const state = {
    mode: "story", // "story" | "endless"
    stageIndex: 0,
    endlessStreak: 0,
    boss: null,
    playerHp: 2,
    playerMaxHp: 2,
    enemyHp: 2,
    enemyMaxHp: 2,
    defuseProgress: 0, // 0 ~ 100
    round: 1,
    maxRounds: 6,
    timeLeft: 12.0,
    flashUses: 1,
    lastPlayerAction: null,
    currentEnemyAction: null,
    displayedTellAction: null,
    totalTurns: 0,
    goodReads: 0,
    fakeSuccessCount: 0,
    isResolving: false,
    isMatchOver: false
  };

  // DOM 缓存
  const el = {
    app: document.getElementById("app"),
    screenTitle: document.getElementById("screen-title"),
    screenBattle: document.getElementById("screen-battle"),
    stageCards: document.getElementById("stage-cards"),
    progressSummary: document.getElementById("progress-summary"),
    btnStartStory: document.getElementById("btn-start-story"),
    btnStartEndless: document.getElementById("btn-start-endless"),
    btnRules: document.getElementById("btn-rules"),
    btnBgm: document.getElementById("btn-bgm"),
    bgmIcon: document.getElementById("bgm-icon"),
    bgmVolume: document.getElementById("bgm-volume"),
    btnSound: document.getElementById("btn-sound"),
    soundIcon: document.getElementById("sound-icon"),
    btnHome: document.getElementById("btn-home"),

    // HUD
    playerHpBar: document.getElementById("player-hp-bar"),
    playerStreakBadge: document.getElementById("player-streak-badge"),
    enemyHpBar: document.getElementById("enemy-hp-bar"),
    enemyName: document.getElementById("enemy-name"),
    enemyRankBadge: document.getElementById("enemy-rank-badge"),
    enemyAvatarBox: document.getElementById("enemy-avatar-box"),
    stagePill: document.getElementById("stage-pill"),
    timerDisplay: document.getElementById("timer-display"),
    defusePercent: document.getElementById("defuse-percent"),
    defuseFill: document.getElementById("defuse-fill"),
    roundCounter: document.getElementById("round-counter"),
    tellSummary: document.getElementById("tell-summary"),
    enemyBubble: document.getElementById("enemy-bubble"),
    enemyBubbleText: document.getElementById("enemy-bubble-text"),
    playerBubble: document.getElementById("player-bubble"),
    playerBubbleText: document.getElementById("player-bubble-text"),
    turnLogBar: document.getElementById("turn-log-bar"),

    // SVG 舞台元素
    svgPlayer: document.getElementById("svg-player"),
    svgEnemy: document.getElementById("svg-enemy"),
    playerWire: document.getElementById("player-wire"),
    playerMuzzle: document.getElementById("player-muzzle"),
    enemyBody: document.getElementById("enemy-body"),
    enemyHair: document.getElementById("enemy-hair"),
    enemySweat: document.getElementById("enemy-sweat"),
    enemySign: document.getElementById("enemy-sign"),
    enemyMuzzle: document.getElementById("enemy-muzzle"),
    spikeAura: document.getElementById("spike-aura"),
    spikeCore: document.getElementById("spike-core"),
    spikeSoundRing: document.getElementById("spike-sound-ring"),
    bulletTracer: document.getElementById("bullet-tracer"),

    // 手牌
    cardsDock: document.getElementById("cards-dock"),
    cardButtons: Array.from(document.querySelectorAll(".tactic-card")),
    cardFlashBtn: document.getElementById("card-flash-btn"),
    flashUsesBadge: document.getElementById("flash-uses-badge"),

    // 特效
    fxFlash: document.getElementById("fx-flash"),
    fxDamage: document.getElementById("fx-damage"),
    fxComicBanner: document.getElementById("fx-comic-banner"),
    comicBannerTag: document.getElementById("comic-banner-tag"),
    comicBannerText: document.getElementById("comic-banner-text"),

    // 结算弹窗
    modalResult: document.getElementById("modal-result"),
    resultBadge: document.getElementById("result-badge"),
    resultTitle: document.getElementById("result-title"),
    resultQuote: document.getElementById("result-quote"),
    statRankTitle: document.getElementById("stat-rank-title"),
    statAccuracy: document.getElementById("stat-accuracy"),
    statTimeLeft: document.getElementById("stat-time-left"),
    statWinType: document.getElementById("stat-win-type"),
    btnNextStage: document.getElementById("btn-next-stage"),
    btnRetryStage: document.getElementById("btn-retry-stage"),
    btnBackMenu: document.getElementById("btn-back-menu"),

    // 规则弹窗
    modalRules: document.getElementById("modal-rules"),
    btnCloseRules: document.getElementById("btn-close-rules")
  };

  /* ==================== 初始化与事件绑定 ==================== */
  function init() {
    renderStageSelector();
    syncAudioUI();
    bindEvents();
  }

  function syncAudioUI() {
    const sfxOn = SoundFX.isEnabled();
    const bgmOn = SoundFX.isBgmEnabled();
    const volPct = Math.round(SoundFX.getBgmVolume() * 100);
    el.soundIcon.textContent = sfxOn ? "🔊" : "🔇";
    el.btnSound.classList.toggle("muted", !sfxOn);
    el.bgmIcon.textContent = bgmOn ? "🎵" : "🔕";
    el.btnBgm.classList.toggle("muted", !bgmOn);
    el.bgmVolume.value = String(bgmOn ? volPct : 0);
  }

  function loadSave() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          cleared: Array.isArray(parsed.cleared) ? parsed.cleared : [],
          bestEndless: Number(parsed.bestEndless) || 0
        };
      }
    } catch (_) {}
    return { cleared: [], bestEndless: 0 };
  }

  function persistSave() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
    } catch (_) {}
  }

  function bindEvents() {
    el.btnStartStory.addEventListener("click", () => {
      SoundFX.click();
      // 优先跳到第一个未通关关卡，全通则从第1关开始
      const nextIdx = BOSS_STAGES.findIndex((b) => !save.cleared.includes(b.id));
      startMatch("story", nextIdx >= 0 ? nextIdx : 0);
    });

    el.btnStartEndless.addEventListener("click", () => {
      SoundFX.click();
      state.endlessStreak = 0;
      startMatch("endless", 0);
    });

    el.btnRules.addEventListener("click", () => {
      SoundFX.click();
      el.modalRules.classList.remove("hidden");
    });

    el.btnCloseRules.addEventListener("click", () => {
      SoundFX.click();
      el.modalRules.classList.add("hidden");
    });

    el.modalRules.addEventListener("click", (e) => {
      if (e.target === el.modalRules) {
        el.modalRules.classList.add("hidden");
      }
    });

    // 首次用户交互自动解锁并播放背景音乐
    const unlockOnce = () => {
      SoundFX.unlockBgm();
      window.removeEventListener("pointerdown", unlockOnce);
      window.removeEventListener("keydown", unlockOnce);
    };
    window.addEventListener("pointerdown", unlockOnce, { passive: true });
    window.addEventListener("keydown", unlockOnce, { passive: true });

    el.btnBgm.addEventListener("click", () => {
      SoundFX.toggleBgm();
      syncAudioUI();
    });

    el.bgmVolume.addEventListener("input", (e) => {
      const val = Number(e.target.value) / 100;
      SoundFX.setBgmVolume(val);
      if (val === 0 && SoundFX.isBgmEnabled()) {
        SoundFX.toggleBgm();
      }
      syncAudioUI();
    });

    el.btnSound.addEventListener("click", () => {
      SoundFX.toggle();
      syncAudioUI();
    });

    el.btnHome.addEventListener("click", () => {
      SoundFX.click();
      showTitleScreen();
    });

    // 出牌按钮
    el.cardButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        const action = btn.dataset.action;
        if (action) playCard(action);
      });
    });

    // 键盘快捷键 1 / 2 / 3 / 4
    window.addEventListener("keydown", (e) => {
      if (!el.screenBattle.classList.contains("active")) return;
      if (!el.modalResult.classList.contains("hidden")) return;
      if (!el.modalRules.classList.contains("hidden")) return;
      const keyMap = { "1": "fake", "2": "stick", "3": "peek", "4": "flash" };
      if (keyMap[e.key]) {
        playCard(keyMap[e.key]);
      }
    });

    // 结算弹窗按钮
    el.btnNextStage.addEventListener("click", () => {
      SoundFX.click();
      el.modalResult.classList.add("hidden");
      if (state.mode === "endless") {
        const nextBossIdx = Math.floor(Math.random() * BOSS_STAGES.length);
        startMatch("endless", nextBossIdx);
      } else {
        const nextIdx = (state.stageIndex + 1) % BOSS_STAGES.length;
        startMatch("story", nextIdx);
      }
    });

    el.btnRetryStage.addEventListener("click", () => {
      SoundFX.click();
      el.modalResult.classList.add("hidden");
      if (state.mode === "endless") {
        state.endlessStreak = 0;
      }
      startMatch(state.mode, state.stageIndex);
    });

    el.btnBackMenu.addEventListener("click", () => {
      SoundFX.click();
      el.modalResult.classList.add("hidden");
      showTitleScreen();
    });
  }

  /* ==================== 标题与选关渲染 ==================== */
  function showTitleScreen() {
    el.screenBattle.classList.remove("active");
    el.screenTitle.classList.add("active");
    el.btnHome.classList.add("hidden");
    el.modalResult.classList.add("hidden");
    renderStageSelector();
  }

  function renderStageSelector() {
    el.progressSummary.textContent =
      `已通关 ${save.cleared.length} / ${BOSS_STAGES.length}` +
      (save.bestEndless > 0 ? ` · 无限最高 ${save.bestEndless} 连胜` : "");

    el.stageCards.innerHTML = "";
    BOSS_STAGES.forEach((boss, idx) => {
      const isCleared = save.cleared.includes(boss.id);
      const btn = document.createElement("button");
      btn.className = `stage-item${isCleared ? " cleared" : ""}`;
      btn.innerHTML = `
        <div class="stage-item-num">STAGE 0${boss.id}</div>
        ${isCleared ? '<span class="stage-cleared-tag">✓ 已击败</span>' : ""}
        <div class="stage-item-name">${boss.name}</div>
        <div class="stage-item-rank">${boss.rank}</div>
        <div class="stage-item-trait">${boss.trait}</div>
      `;
      btn.addEventListener("click", () => {
        SoundFX.click();
        startMatch("story", idx);
      });
      el.stageCards.appendChild(btn);
    });
  }

  /* ==================== 开局初始化 ==================== */
  function startMatch(mode, stageIndex) {
    const boss = BOSS_STAGES[stageIndex];
    state.mode = mode;
    state.stageIndex = stageIndex;
    state.boss = boss;
    state.playerMaxHp = 2;
    state.playerHp = 2;
    state.enemyMaxHp = boss.hp;
    state.enemyHp = boss.hp;
    state.defuseProgress = 0;
    state.round = 1;
    state.maxRounds = boss.maxRounds;
    state.timeLeft = boss.maxRounds * 2.0;
    state.flashUses = 1;
    state.lastPlayerAction = null;
    state.totalTurns = 0;
    state.goodReads = 0;
    state.fakeSuccessCount = 0;
    state.isResolving = false;
    state.isMatchOver = false;

    // 切屏
    el.screenTitle.classList.remove("active");
    el.screenBattle.classList.add("active");
    el.btnHome.classList.remove("hidden");
    el.modalResult.classList.add("hidden");

    // 渲染敌方外观与 HUD
    el.enemyName.textContent = boss.name;
    el.enemyRankBadge.textContent = boss.rank;
    el.enemyBody.setAttribute("stroke", boss.color);
    el.enemyHair.setAttribute("fill", boss.hairColor);
    renderEnemyPortrait(boss);

    if (mode === "endless") {
      el.stagePill.textContent = `ENDLESS · 第 ${state.endlessStreak + 1} 场`;
      el.playerStreakBadge.textContent = `连胜 ${state.endlessStreak}`;
      el.playerStreakBadge.classList.remove("hidden");
    } else {
      el.stagePill.textContent = `STAGE ${boss.id} / ${BOSS_STAGES.length}`;
      el.playerStreakBadge.classList.add("hidden");
    }

    el.turnLogBar.textContent = `${boss.name}：${boss.introQuote}`;
    resetActorPoses();
    updateHUD();
    prepareTurn();
  }

  function renderEnemyPortrait(boss) {
    el.enemyAvatarBox.style.borderColor = boss.color;
    el.enemyAvatarBox.innerHTML = `
      <svg viewBox="0 0 64 64" class="mini-portrait">
        <rect width="64" height="64" fill="#1b141a" />
        <circle cx="32" cy="36" r="16" fill="#f3c6a5" />
        <path d="M14 30 C16 12, 48 12, 50 30 L44 23 L32 28 L20 22 Z" fill="${boss.hairColor}" />
        <rect x="46" y="29" width="6" height="12" rx="3" fill="${boss.color}" />
        <circle cx="26" cy="36" r="2.5" fill="#0f1923" />
        <circle cx="38" cy="36" r="2.5" fill="#0f1923" />
        <path d="M22 30 L29 33 M42 30 L35 33" stroke="#0f1923" stroke-width="2.2" stroke-linecap="round" />
        <path d="M27 44 Q32 41 37 44" stroke="#0f1923" stroke-width="2.2" fill="none" stroke-linecap="round" />
      </svg>
    `;
  }

  /* ==================== 回合准备与读心线索 ==================== */
  function prepareTurn() {
    if (state.isMatchOver) return;

    // AI 选出本回合真实动作
    const actualAction = state.boss.chooseAction(state);
    state.currentEnemyAction = actualAction;

    // 根据对手诚实度决定线索是否直白（大部分时候诚实，高段位偶尔放烟雾弹）
    let tellAction = actualAction;
    if (Math.random() > state.boss.honesty) {
      const others = ["rush", "hide", "jiggle"].filter((a) => a !== actualAction);
      tellAction = others[Math.floor(Math.random() * others.length)];
    }
    state.displayedTellAction = tellAction;

    const tell = TELL_LIBRARY[tellAction];
    const bubbleText = tell.bubbles[Math.floor(Math.random() * tell.bubbles.length)];

    el.roundCounter.textContent = `第 ${state.round} / ${state.maxRounds} 回合`;
    el.tellSummary.textContent = tell.summary;
    el.enemyBubbleText.textContent = bubbleText;
    el.enemyBubble.classList.remove("hidden");
    el.playerBubble.classList.add("hidden");

    applyEnemyTellVisual(tell.visual);
    SoundFX.spikeBeep(state.timeLeft <= 4.0);
    setCardsEnabled(true);
  }

  function applyEnemyTellVisual(visualType) {
    resetActorPoses();
    if (visualType === "rush_ready") {
      // 往前倾、准备拉出来
      el.svgEnemy.setAttribute("transform", "translate(662, 212)");
      el.enemySign.textContent = "!";
      el.enemySign.setAttribute("fill", "#ff4655");
      el.enemySign.setAttribute("opacity", "1");
    } else if (visualType === "hide_deep") {
      // 缩在箱子后面冒冷汗
      el.svgEnemy.setAttribute("transform", "translate(708, 228)");
      el.enemySweat.setAttribute("opacity", "1");
      el.enemySign.textContent = "...";
      el.enemySign.setAttribute("fill", "#00e5ff");
      el.enemySign.setAttribute("opacity", "0.9");
    } else if (visualType === "jiggle_scout") {
      // 探头偷看
      el.svgEnemy.setAttribute("transform", "translate(678, 200)");
      el.enemySign.textContent = "?";
      el.enemySign.setAttribute("fill", "#ffd60a");
      el.enemySign.setAttribute("opacity", "1");
    }
  }

  function resetActorPoses() {
    el.svgPlayer.setAttribute("transform", "translate(310, 222)");
    el.svgEnemy.setAttribute("transform", "translate(690, 214)");
    el.playerWire.setAttribute("opacity", "0");
    el.playerMuzzle.setAttribute("opacity", "0");
    el.enemyMuzzle.setAttribute("opacity", "0");
    el.enemySweat.setAttribute("opacity", "0");
    el.enemySign.setAttribute("opacity", "0");
    el.bulletTracer.setAttribute("opacity", "0");
    el.spikeSoundRing.setAttribute("opacity", "0");
  }

  function setCardsEnabled(enabled) {
    el.cardButtons.forEach((btn) => {
      if (btn.dataset.action === "flash" && state.flashUses <= 0) {
        btn.disabled = true;
      } else {
        btn.disabled = !enabled;
      }
    });
  }

  /* ==================== 核心出牌与克制结算 ==================== */
  function playCard(playerAction) {
    if (state.isResolving || state.isMatchOver) return;
    if (playerAction === "flash" && state.flashUses <= 0) return;

    state.isResolving = true;
    state.totalTurns += 1;
    state.lastPlayerAction = playerAction;
    setCardsEnabled(false);

    if (playerAction === "flash") {
      state.flashUses -= 1;
    }

    const enemyAction = state.currentEnemyAction;
    const outcome = resolveOutcome(playerAction, enemyAction);

    // 播放动作演出
    playTurnAnimation(playerAction, enemyAction, outcome);

    // 更新状态数值
    state.playerHp = Math.max(0, state.playerHp - outcome.playerDmg);
    state.enemyHp = Math.max(0, state.enemyHp - outcome.enemyDmg);
    state.defuseProgress = Math.min(100, state.defuseProgress + outcome.defuseGain);
    if (outcome.goodRead) state.goodReads += 1;
    if (playerAction === "fake" && outcome.enemyDmg > 0) state.fakeSuccessCount += 1;

    // 扣减倒计时（若最后一回合刚好拆满 100%，触发经典 00.01 秒！）
    const rawTimeLeft = Math.max(0, state.timeLeft - 2.0);
    if (state.defuseProgress >= 100 && rawTimeLeft <= 0) {
      state.timeLeft = 0.01;
    } else {
      state.timeLeft = rawTimeLeft;
    }

    // 展示文字战报与漫画大横幅
    const pInfo = PLAYER_ACTIONS[playerAction];
    const eInfo = ENEMY_ACTIONS[enemyAction];
    el.turnLogBar.innerHTML =
      `你出了 <strong>${pInfo.icon} ${pInfo.label}</strong> vs 敌方 <strong>${eInfo.icon} ${eInfo.label}</strong> → ${outcome.log}`;

    el.playerBubbleText.textContent = outcome.playerLine;
    el.playerBubble.classList.remove("hidden");
    el.enemyBubbleText.textContent = outcome.enemyLine;

    showComicBanner(outcome.bannerTag, outcome.bannerText, outcome.bannerType);
    updateHUD();

    // 演出结束后判定胜负或进入下一回合
    setTimeout(() => {
      hideComicBanner();
      state.isResolving = false;

      if (state.enemyHp <= 0) {
        finishMatch(true, "击杀淘汰");
      } else if (state.defuseProgress >= 100) {
        finishMatch(true, state.timeLeft <= 0.05 ? "0.01秒极限拆包" : "爆能器已拆除");
      } else if (state.playerHp <= 0) {
        finishMatch(false, "对枪阵亡");
      } else if (state.round >= state.maxRounds || state.timeLeft <= 0) {
        finishMatch(false, "爆能器引爆");
      } else {
        state.round += 1;
        prepareTurn();
      }
    }, 1350);
  }

  function resolveOutcome(p, e) {
    // 1. 假拆钓鱼
    if (p === "fake") {
      if (e === "rush") {
        return {
          playerDmg: 0, enemyDmg: 1, defuseGain: 0, goodRead: true,
          bannerTag: "MIND READ!", bannerText: "经典钓鱼执法！一枪反杀！", bannerType: "win",
          playerLine: "“真以为我在拆？吃我一枪！”",
          enemyLine: "“卧槽！居然是假拆？！我上当了！”",
          log: "完美钓鱼！反杀敌方 -1 血！"
        };
      }
      if (e === "hide") {
        return {
          playerDmg: 0, enemyDmg: 0, defuseGain: 0, goodRead: false,
          bannerTag: "AWKWARD...", bannerText: "演给空气看呢？白亏 2 秒！", bannerType: "draw",
          playerLine: "“人呢？怎么还不出来？！”",
          enemyLine: "“嘿嘿，我压根没动，继续演！”",
          log: "敌方根本没出来，白白浪费 2 秒！"
        };
      }
      return {
        playerDmg: 0, enemyDmg: 0, defuseGain: 0, goodRead: false,
        bannerTag: "NOPE!", bannerText: "他只晃了一眼，没上当！", bannerType: "draw",
        playerLine: "“啧，这老六真谨慎！”",
        enemyLine: "“差点上当，还好我只是小身位晃一眼！”",
        log: "敌方探头看穿了你的假拆，浪费 2 秒！"
      };
    }

    // 2. 埋头硬拆
    if (p === "stick") {
      if (e === "hide") {
        return {
          playerDmg: 0, enemyDmg: 0, defuseGain: 50, goodRead: true,
          bannerTag: "500 IQ PLAY", bannerText: "他在第一层，你在大气层！", bannerType: "win",
          playerLine: "“赌你不敢出来！直接硬拆 +50%！”",
          enemyLine: "“坏了！！他居然真在硬拆？！”",
          log: "心理碾压！安全拆包进度 +50%！"
        };
      }
      if (e === "rush") {
        return {
          playerDmg: 1, enemyDmg: 0, defuseGain: 0, goodRead: false,
          bannerTag: "CAUGHT!", bannerText: "埋头硬拆被抓个正着！", bannerType: "lose",
          playerLine: "“哎哟！拆包器差点给我打飞了！”",
          enemyLine: "“哈哈！就知道你在硬拆！”",
          log: "硬拆被打断！你受到 1 点伤害！"
        };
      }
      return {
        playerDmg: 1, enemyDmg: 0, defuseGain: 0, goodRead: false,
        bannerTag: "SPOTTED!", bannerText: "被探头抓到硬拆！-1 血！", bannerType: "lose",
        playerLine: "“可恶，被他晃一眼看到了！”",
        enemyLine: "“抓到你在摸包了！吃我一枪！”",
        log: "敌方探头发现你在硬拆，开枪打断！你 -1 血！"
      };
    }

    // 3. 主动抓人
    if (p === "peek") {
      if (e === "jiggle") {
        return {
          playerDmg: 0, enemyDmg: 1, defuseGain: 0, goodRead: true,
          bannerTag: "HEADSHOT!", bannerText: "抓到偷瞄破绽！一枪秒杀！", bannerType: "win",
          playerLine: "“还敢露头晃？直接给你点掉！”",
          enemyLine: "“呃啊！刚探头就吃枪子了！”",
          log: "精准抓到敌方偷瞄 Timing！敌方 -1 血！"
        };
      }
      if (e === "rush") {
        return {
          playerDmg: 1, enemyDmg: 1, defuseGain: 0, goodRead: true,
          bannerTag: "GUNFIGHT!", bannerText: "正面对枪！双方互换一血！", bannerType: "draw",
          playerLine: "“来啊！谁怕谁！”",
          enemyLine: "“正面对枪？互换一血！”",
          log: "正面遭遇激烈交火！双方各 -1 血！"
        };
      }
      return {
        playerDmg: 0, enemyDmg: 0, defuseGain: 0, goodRead: false,
        bannerTag: "EMPTY...", bannerText: "箱子后没人露头，抓了个空！", bannerType: "draw",
        playerLine: "“真能苟啊，头都不带露的！”",
        enemyLine: "“吓死我了，还好我缩得够深！”",
        log: "敌方苟在箱子后面没露头，浪费 2 秒！"
      };
    }

    // 4. 瞬爆闪光（王牌道具）
    if (e === "hide") {
      return {
        playerDmg: 0, enemyDmg: 0, defuseGain: 50, goodRead: true,
        bannerTag: "FLASH & STICK", bannerText: "闪光震慑！白嫖 +50% 拆包！", bannerType: "flash",
        playerLine: "“吃我瞬爆闪！趁现在狂拆！”",
        enemyLine: "“好亮！我躲箱子后面也不敢动了！”",
        log: "闪光弹震慑敌方！你安全拆包进度 +50%！"
      };
    }
    return {
      playerDmg: 0, enemyDmg: 1, defuseGain: 0, goodRead: true,
      bannerTag: "BLINDED!!", bannerText: "瞬爆全白！站着挨打 -1 血！", bannerType: "flash",
      playerLine: "“全白了吧？白给一滴血！”",
      enemyLine: "“啊啊啊我屏幕全白了！！看不见！”",
      log: "完美瞬爆闪！敌方露头被闪瞎，轻松 -1 血！"
    };
  }

  /* ==================== 动画与音效演出 ==================== */
  function playTurnAnimation(p, e, outcome) {
    // 1. 闪光弹白屏
    if (p === "flash") {
      SoundFX.flashbang();
      triggerOverlay(el.fxFlash);
    }

    // 2. 我方动作姿态
    if (p === "stick") {
      el.svgPlayer.setAttribute("transform", "translate(362, 232)");
      el.playerWire.setAttribute("opacity", "1");
      if (outcome.defuseGain > 0) SoundFX.defuseProgress();
    } else if (p === "fake") {
      el.svgPlayer.setAttribute("transform", "translate(345, 222)");
      el.spikeSoundRing.setAttribute("opacity", "1");
      SoundFX.fakeTap();
    } else if (p === "peek") {
      el.svgPlayer.setAttribute("transform", "translate(385, 214)");
    } else if (p === "flash" && outcome.defuseGain > 0) {
      el.svgPlayer.setAttribute("transform", "translate(362, 232)");
      el.playerWire.setAttribute("opacity", "1");
    }

    // 3. 敌方动作姿态
    if (e === "rush") {
      el.svgEnemy.setAttribute("transform", "translate(570, 214)");
    } else if (e === "jiggle") {
      el.svgEnemy.setAttribute("transform", "translate(648, 206)");
    } else {
      el.svgEnemy.setAttribute("transform", "translate(715, 230)");
      el.enemySweat.setAttribute("opacity", "1");
    }

    // 4. 开枪与受击反馈
    if (outcome.enemyDmg > 0) {
      el.playerMuzzle.setAttribute("opacity", "1");
      el.bulletTracer.setAttribute("stroke", "#00e5ff");
      el.bulletTracer.setAttribute("opacity", "1");
      SoundFX.gunshot();
      SoundFX.killChime();
      triggerShake();
    }
    if (outcome.playerDmg > 0) {
      el.enemyMuzzle.setAttribute("opacity", "1");
      el.bulletTracer.setAttribute("stroke", "#ff4655");
      el.bulletTracer.setAttribute("opacity", "1");
      SoundFX.hitDamage();
      triggerOverlay(el.fxDamage);
      triggerShake();
    }
    if (outcome.enemyDmg === 0 && outcome.playerDmg === 0 && outcome.defuseGain === 0) {
      SoundFX.awkward();
    }
  }

  function triggerOverlay(node) {
    node.classList.remove("active");
    void node.offsetWidth;
    node.classList.add("active");
  }

  function triggerShake() {
    el.app.classList.remove("shake");
    void el.app.offsetWidth;
    el.app.classList.add("shake");
  }

  function showComicBanner(tag, text, type) {
    el.fxComicBanner.className = `fx-comic-banner type-${type}`;
    el.comicBannerTag.textContent = tag;
    el.comicBannerText.textContent = text;
  }

  function hideComicBanner() {
    el.fxComicBanner.classList.add("hidden");
  }

  /* ==================== HUD 刷新 ==================== */
  function updateHUD() {
    // 血条
    renderHpPips(el.playerHpBar, state.playerHp, state.playerMaxHp, false);
    renderHpPips(el.enemyHpBar, state.enemyHp, state.enemyMaxHp, true);

    // 倒计时
    el.timerDisplay.textContent = state.timeLeft.toFixed(2).padStart(5, "0");
    if (state.timeLeft <= 4.0) {
      el.timerDisplay.classList.add("urgent");
      el.spikeAura.setAttribute("fill", "url(#spikeDangerGlow)");
      el.spikeCore.setAttribute("fill", "#ff4655");
    } else {
      el.timerDisplay.classList.remove("urgent");
      el.spikeAura.setAttribute("fill", "url(#spikeGlow)");
      el.spikeCore.setAttribute("fill", "#00e5ff");
    }

    // 拆包进度
    el.defusePercent.textContent = `${state.defuseProgress}%`;
    el.defuseFill.style.width = `${state.defuseProgress}%`;

    // 闪光弹次数
    el.flashUsesBadge.textContent = state.flashUses > 0 ? `剩余 ${state.flashUses} 次` : "已用完";
  }

  function renderHpPips(container, current, max, isEnemy) {
    container.innerHTML = "";
    for (let i = 0; i < max; i++) {
      const pip = document.createElement("div");
      pip.className = `hp-pip${isEnemy ? " enemy" : ""}${i >= current ? " lost" : ""}`;
      container.appendChild(pip);
    }
  }

  /* ==================== 结算与战报称号 ==================== */
  function finishMatch(isWin, winType) {
    state.isMatchOver = true;
    setCardsEnabled(false);

    const accuracy = state.totalTurns > 0
      ? Math.round((state.goodReads / state.totalTurns) * 100)
      : 0;

    let rankTitle = "黑铁演员";
    let quote = "“没事，下把起奥丁把他们全突突了！”";

    if (isWin) {
      SoundFX.winFanfare();
      if (state.mode === "story" && !save.cleared.includes(state.boss.id)) {
        save.cleared.push(state.boss.id);
        persistSave();
      }
      if (state.mode === "endless") {
        state.endlessStreak += 1;
        if (state.endlessStreak > save.bestEndless) {
          save.bestEndless = state.endlessStreak;
          persistSave();
        }
      }

      if (state.timeLeft <= 0.05) {
        rankTitle = "0.01秒极限战神";
        quote = "“0.01 秒拆包成功！对面血压已经冲破天灵盖！”";
      } else if (state.fakeSuccessCount >= 2) {
        rankTitle = "奥斯卡假拆影帝";
        quote = "“连骗两次！对面现在听到滴滴声都有心理阴影了！”";
      } else if (accuracy >= 80) {
        rankTitle = "赋能读心大师";
        quote = "“你在大气层俯视全场，对手的底裤都被你看穿了！”";
      } else {
        rankTitle = "残局翻盘专家";
        quote = "“稳得一批！这波残局直接收录今日十佳镜头！”";
      }
    } else {
      SoundFX.loseBoom();
      if (winType === "爆能器引爆") {
        rankTitle = "演戏超时选手";
        quote = "“轰——！演得太投入，忘了自己还要拆包！”";
      } else {
        rankTitle = "经典残局背景板";
        quote = "“差一点点！再观察下对面气泡里的破绽就能反杀！”";
      }
    }

    el.resultBadge.textContent = isWin ? "CLUTCH VICTORY" : "ROUND LOST";
    el.resultBadge.className = `result-badge ${isWin ? "win" : "lose"}`;
    el.resultTitle.textContent = isWin
      ? (state.mode === "endless" ? `连胜 +1！（当前 ${state.endlessStreak} 连胜）` : `击败 ${state.boss.name}！`)
      : `残局惜败 · ${winType}`;
    el.resultQuote.textContent = quote;

    el.statRankTitle.textContent = rankTitle;
    el.statAccuracy.textContent = `${accuracy}%`;
    el.statTimeLeft.textContent = `${state.timeLeft.toFixed(2)}s`;
    el.statWinType.textContent = winType;

    // 按钮显隐
    if (isWin) {
      el.btnNextStage.classList.remove("hidden");
      if (state.mode === "endless") {
        el.btnNextStage.textContent = "继续下一场连胜 ▶";
      } else if (state.stageIndex < BOSS_STAGES.length - 1) {
        el.btnNextStage.textContent = `挑战下一关：${BOSS_STAGES[state.stageIndex + 1].name} ▶`;
      } else {
        el.btnNextStage.textContent = "全关制霸！再战第 1 关 ▶";
      }
    } else {
      el.btnNextStage.classList.add("hidden");
    }

    el.modalResult.classList.remove("hidden");
  }

  init();
})();
