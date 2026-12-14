/* ==========================================================
   bosses.js — 5 位性格各异的《无畏契约》残局对手配置
   敌方动作枚举：
   - "rush"   : 冲出来打（克 硬拆，被 假拆 反杀）
   - "hide"   : 苟着不动（克 假拆，被 硬拆 血赚）
   - "jiggle" : 探头偷看（克 硬拆，被 主动抓人 秒杀）
   ========================================================== */

const ENEMY_ACTIONS = {
  rush: { id: "rush", label: "冲出来打", icon: "🔫" },
  hide: { id: "hide", label: "苟着不动", icon: "📦" },
  jiggle: { id: "jiggle", label: "探头偷看", icon: "👀" }
};

const PLAYER_ACTIONS = {
  fake: { id: "fake", label: "假拆钓鱼", icon: "🎭" },
  stick: { id: "stick", label: "埋头硬拆", icon: "🔧" },
  peek: { id: "peek", label: "主动抓人", icon: "👁️" },
  flash: { id: "flash", label: "瞬爆闪光", icon: "🔦" }
};

// 读心线索库：每个敌方动作对应视觉微表情 + 提示语 + 心理独白
const TELL_LIBRARY = {
  rush: {
    visual: "rush_ready",
    summary: "枪管伸出了箱子，脚步声躁动，似要冲出来！",
    bubbles: [
      "“他敢碰包我就直接拉出去一枪秒了他！”",
      "“忍不住了！干拉！干拉！冲出去就是干！”",
      "“听见拆包声了？这波必抓他个正着！”",
      "“管他真假，老子直接拉出来对枪！”"
    ]
  },
  hide: {
    visual: "hide_deep",
    summary: "整个人缩在箱子后面发抖，明显想拖时间！",
    bubbles: [
      "“稳住稳住…时间站在我这边，千万别出去！”",
      "“他肯定在假拆骗我，我躲死在箱子后面！”",
      "“不露头就是赢，让爆能器替我打工！”",
      "“心率 180 了…苟住！苟住就能赢！”"
    ]
  },
  jiggle: {
    visual: "jiggle_scout",
    summary: "头顶悄悄探出一点，正在左右小身位偷瞄！",
    bubbles: [
      "“先小身位晃一眼，看看他是不是在演戏…”",
      "“不急着硬拼，我探个头收集一下信息！”",
      "“露半个身位看一眼就缩回来，完美！”",
      "“让我瞅瞅你手里拿的是拆包器还是枪…”"
    ]
  }
};

const BOSS_STAGES = [
  {
    id: 1,
    name: "暴躁黑铁哥",
    rank: "黑铁 I",
    hp: 2,
    maxRounds: 6,
    honesty: 0.9, // 90% 的概率言行一致，新手极易读懂并爽玩“假拆”
    color: "#ff4655",
    hairColor: "#2d1e1e",
    trait: "急性子，听见动静就爱冲出来干拉！",
    introQuote: "“兄弟别拆了，你一碰包我就冲出来给你一梭子！”",
    chooseAction(state) {
      // 黑铁哥非常爱冲出来打，尤其当拆包进度 >= 50% 时更急
      const weights = state.defuseProgress >= 50
        ? { rush: 0.78, hide: 0.1, jiggle: 0.12 }
        : { rush: 0.65, hide: 0.2, jiggle: 0.15 };
      return weightedPick(weights);
    }
  },
  {
    id: 2,
    name: "怂包老六",
    rank: "白银 II",
    hp: 2,
    maxRounds: 6,
    honesty: 0.85,
    color: "#22c55e",
    hairColor: "#1b2e22",
    trait: "死活苟在箱子后面，专治爱演戏的假拆党！",
    introQuote: "“想骗我出去？做梦！我就缩在箱子后面看你演！”",
    chooseAction(state) {
      // 怂包极度爱苟，但如果你已经拆到 50% 且时间紧，他也会偶尔急着出来
      if (state.defuseProgress >= 50 && state.round >= 4) {
        return weightedPick({ rush: 0.45, hide: 0.35, jiggle: 0.2 });
      }
      return weightedPick({ rush: 0.15, hide: 0.68, jiggle: 0.17 });
    }
  },
  {
    id: 3,
    name: "侦查细节怪",
    rank: "黄金 III",
    hp: 2,
    maxRounds: 6,
    honesty: 0.8,
    color: "#a855f7",
    hairColor: "#2e1a47",
    trait: "最爱小身位探头偷看，普通假拆骗不到他！",
    introQuote: "“假拆对我没用，我只小身位晃一眼收集信息。”",
    chooseAction(state) {
      if (state.defuseProgress >= 50) {
        return weightedPick({ rush: 0.35, hide: 0.15, jiggle: 0.5 });
      }
      return weightedPick({ rush: 0.18, hide: 0.22, jiggle: 0.6 });
    }
  },
  {
    id: 4,
    name: "多疑心理师",
    rank: "超凡 II",
    hp: 2,
    maxRounds: 6,
    honesty: 0.72,
    color: "#f59e0b",
    hairColor: "#3b2608",
    trait: "会记住你上回合的出牌，疯狂跟你玩套娃博弈！",
    introQuote: "“我知道你知道我知道你在假拆——来比比谁在大气层！”",
    chooseAction(state) {
      // 记忆反制逻辑：针对玩家上回合的牌反着来
      const last = state.lastPlayerAction;
      if (last === "fake") {
        // 你上回合假拆了，他猜你这回合可能继续假拆或硬拆 → 偏爱苟着或偷看
        return weightedPick({ rush: 0.18, hide: 0.48, jiggle: 0.34 });
      }
      if (last === "stick") {
        // 你上回合硬拆了，他觉得你会贪心再硬拆 → 偏爱冲出来打
        return weightedPick({ rush: 0.58, hide: 0.14, jiggle: 0.28 });
      }
      if (last === "peek") {
        // 你上回合抓人了，他更小心 → 偏爱苟着或直接干拉
        return weightedPick({ rush: 0.45, hide: 0.4, jiggle: 0.15 });
      }
      return weightedPick({ rush: 0.35, hide: 0.33, jiggle: 0.32 });
    }
  },
  {
    id: 5,
    name: "赋能残局王",
    rank: "赋能战魂",
    hp: 3,
    maxRounds: 6,
    honesty: 0.66, // 偶尔会放假烟雾弹，但仍有强可读性
    color: "#00e5ff",
    hairColor: "#0e2a38",
    trait: "3 滴血终极 BOSS！高智商混合战术，极限心理战！",
    introQuote: "“欢迎来到赋能局残局，0.01 秒定胜负，别眨眼！”",
    chooseAction(state) {
      if (state.defuseProgress >= 50) {
        // 拆了一半时极其激进且狡猾
        return weightedPick({ rush: 0.46, hide: 0.16, jiggle: 0.38 });
      }
      if (state.lastPlayerAction === "fake") {
        return weightedPick({ rush: 0.25, hide: 0.4, jiggle: 0.35 });
      }
      return weightedPick({ rush: 0.36, hide: 0.32, jiggle: 0.32 });
    }
  }
];

function weightedPick(weights) {
  const entries = Object.entries(weights);
  const total = entries.reduce((sum, [, w]) => sum + w, 0);
  let r = Math.random() * total;
  for (const [key, w] of entries) {
    r -= w;
    if (r <= 0) return key;
  }
  return entries[0][0];
}
