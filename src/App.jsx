import React, { useEffect, useMemo, useState } from "react";
import "./App.css";

const API_BASE = "http://127.0.0.1:8000";

const INITIAL_STATE = {
  RankName: "Iron",
  duration_min: 0,
  kill_diff: 0,
  tower_diff: 0,
  dragon_diff: 0,
  baron_diff: 0,
  herald_diff: 0,
  voidgrub_diff: 0,
  kills_per_min: 0,
  avg_gold_per_min: 0,
  avg_cs_per_min: 0,
  avg_kda_ratio: 0,
  avg_vision_score: 0,
};

const INITIAL_COMBO = {
  dragon: false,
  tower: false,
  grub: false,
  gold: false,
  vision: false,
  kill: false,
};

const INITIAL_DRAFT = {
  b1_champ: "",
  b2_champ: "",
  b3_champ: "",
  b4_champ: "",
  b5_champ: "",
  r1_champ: "",
  r2_champ: "",
  r3_champ: "",
  r4_champ: "",
  r5_champ: "",
};

const INITIAL_BANS = {
  b_ban_1: "",
  b_ban_2: "",
  b_ban_3: "",
  b_ban_4: "",
  b_ban_5: "",
  r_ban_1: "",
  r_ban_2: "",
  r_ban_3: "",
  r_ban_4: "",
  r_ban_5: "",
};

const INITIAL_SLOT_SEARCH = {
  b1_champ: "",
  b2_champ: "",
  b3_champ: "",
  b4_champ: "",
  b5_champ: "",
  r1_champ: "",
  r2_champ: "",
  r3_champ: "",
  r4_champ: "",
  r5_champ: "",
};

const BLUE_DRAFT_SLOTS = [
  { key: "b1_champ", label: "BLUE 1 (탑/1픽)", shortLabel: "B1", side: "blue" },
  { key: "b2_champ", label: "BLUE 2 (정글/2픽)", shortLabel: "B2", side: "blue" },
  { key: "b3_champ", label: "BLUE 3 (미드/3픽)", shortLabel: "B3", side: "blue" },
  { key: "b4_champ", label: "BLUE 4 (원딜/4픽)", shortLabel: "B4", side: "blue" },
  { key: "b5_champ", label: "BLUE 5 (서폿/5픽)", shortLabel: "B5", side: "blue" },
];

const RED_DRAFT_SLOTS = [
  { key: "r1_champ", label: "RED 1 (탑/1픽)", shortLabel: "R1", side: "red" },
  { key: "r2_champ", label: "RED 2 (정글/2픽)", shortLabel: "R2", side: "red" },
  { key: "r3_champ", label: "RED 3 (미드/3픽)", shortLabel: "R3", side: "red" },
  { key: "r4_champ", label: "RED 4 (원딜/4픽)", shortLabel: "R4", side: "red" },
  { key: "r5_champ", label: "RED 5 (서폿/5픽)", shortLabel: "R5", side: "red" },
];

const DRAFT_SLOT_LABELS = [...BLUE_DRAFT_SLOTS, ...RED_DRAFT_SLOTS];

const BLUE_BAN_SLOTS = [
  { key: "b_ban_1", label: "BLUE BAN 1", shortLabel: "BB1", side: "blue" },
  { key: "b_ban_2", label: "BLUE BAN 2", shortLabel: "BB2", side: "blue" },
  { key: "b_ban_3", label: "BLUE BAN 3", shortLabel: "BB3", side: "blue" },
  { key: "b_ban_4", label: "BLUE BAN 4", shortLabel: "BB4", side: "blue" },
  { key: "b_ban_5", label: "BLUE BAN 5", shortLabel: "BB5", side: "blue" },
];

const RED_BAN_SLOTS = [
  { key: "r_ban_1", label: "RED BAN 1", shortLabel: "RB1", side: "red" },
  { key: "r_ban_2", label: "RED BAN 2", shortLabel: "RB2", side: "red" },
  { key: "r_ban_3", label: "RED BAN 3", shortLabel: "RB3", side: "red" },
  { key: "r_ban_4", label: "RED BAN 4", shortLabel: "RB4", side: "red" },
  { key: "r_ban_5", label: "RED BAN 5", shortLabel: "RB5", side: "red" },
];

const BAN_SLOT_LABELS = [...BLUE_BAN_SLOTS, ...RED_BAN_SLOTS];

const CHAMPION_ICON_ALIAS = {
  wukong: "MonkeyKing",
  monkeyking: "MonkeyKing",
  fiddlesticks: "Fiddlesticks",
  nunuandwillump: "Nunu",
  renataglasc: "Renata",
  belveth: "Belveth",
  ksante: "KSante",
  chogath: "Chogath",
  kha6: "Khazix",
  khazix: "Khazix",
  kogmaw: "KogMaw",
  leesin: "LeeSin",
  masteryi: "MasterYi",
  missfortune: "MissFortune",
  rek6: "RekSai",
  reksai: "RekSai",
  jarvaniv: "JarvanIV",
  twistedfate: "TwistedFate",
  xinzhao: "XinZhao",
  aurelionsol: "AurelionSol",
  drmundo: "DrMundo",
  tahmkench: "TahmKench",
};

function normalizeKey(raw) {
  if (!raw) return "";
  const cleaned = String(raw).replace(/[^A-Za-z0-9]/g, "");
  if (!cleaned) return "";
  return CHAMPION_ICON_ALIAS[cleaned.toLowerCase()] || cleaned;
}

function getChampionIconCandidates(champObj, koToKeyMap = null) {
  if (!champObj) return [];

  const koName = String(champObj.champion_name || champObj.name || "").trim();
  const mappedFromKo = koName && koToKeyMap ? koToKeyMap.get(koName) : "";

  const rawEn =
    champObj.champion_name_en ||
    champObj.en_name ||
    champObj.champion_en ||
    champObj.english_name ||
    champObj.champ_en ||
    champObj.key ||
    champObj.id ||
    champObj.champion_key ||
    "";
  const normalizedEn = normalizeKey(rawEn);

  const orderedKeys = [mappedFromKo, normalizedEn].filter(Boolean);
  const uniqueKeys = Array.from(new Set(orderedKeys));

  const urls = [];
  for (const k of uniqueKeys) {
    urls.push(`/champions/${k}.png`);
    if (k.toLowerCase() !== k) {
      urls.push(`/champions/${k.toLowerCase()}.png`);
    }
  }
  return Array.from(new Set(urls));
}

const PARAMETER_FIELDS = [
  { key: "kill_diff", label: "킬 격차", min: -30, max: 30, step: 1 },
  { key: "tower_diff", label: "포탑 격차", min: -15, max: 15, step: 1 },
  { key: "dragon_diff", label: "드래곤 격차", min: -10, max: 10, step: 1 },
  { key: "voidgrub_diff", label: "공허유충 격차", min: -6, max: 6, step: 1 },
  { key: "baron_diff", label: "바론 격차", min: -6, max: 6, step: 1 },
  { key: "herald_diff", label: "전령 격차", min: -6, max: 6, step: 1 },
  { key: "avg_gold_per_min", label: "분당 골드", min: -500, max: 1000, step: 5 },
  { key: "avg_cs_per_min", label: "분당 CS", min: -15, max: 15, step: 0.2 },
  { key: "avg_kda_ratio", label: "팀 평균 KDA", min: -15, max: 15, step: 0.1 },
  { key: "avg_vision_score", label: "평균 시야 점수", min: -50, max: 100, step: 1 },
  { key: "kills_per_min", label: "분당 킬 수", min: -5, max: 5, step: 0.05 },
];

const SCENARIO_QUICK_FIELDS = [
  { key: "kill_diff", label: "킬 격차", step: 1 },
  { key: "avg_gold_per_min", label: "분당 골드", step: 5 },
  { key: "dragon_diff", label: "드래곤 격차", step: 1 },
  { key: "tower_diff", label: "포탑 격차", step: 1 },
];

const SCENARIO_PRESETS = [
  {
    id: "custom-a",
    title: "커스텀 슬롯 A",
    desc: "1번 탭 스냅샷 저장 또는 핵심 격차 비교용 슬롯",
    state: { ...INITIAL_STATE },
  },
  {
    id: "custom-b",
    title: "커스텀 슬롯 B",
    desc: "대안 상황과 승률을 나란히 비교하는 슬롯",
    state: { ...INITIAL_STATE },
  },
  {
    id: "custom-c",
    title: "커스텀 슬롯 C",
    desc: "역전·교전·오브젝트 중심 수치를 담아 두는 슬롯",
    state: { ...INITIAL_STATE },
  },
  {
    id: "custom-d",
    title: "커스텀 슬롯 D",
    desc: "스튜디오로 불러올 후보 시나리오 슬롯",
    state: { ...INITIAL_STATE },
  },
];

const SITUATION_TEMPLATES = [
  {
    id: "comeback-setup",
    badge: "역전 세팅",
    title: "킬·골드 열세 반등 구도",
    desc: "킬 격차 -6, 포탑 -2, 분당 골드 -80으로 시작해 어떤 지표부터 만회해야 승률이 오르는지 확인합니다.",
    state: {
      ...INITIAL_STATE,
      duration_min: 22,
      kill_diff: -6,
      tower_diff: -2,
      dragon_diff: -1,
      avg_gold_per_min: -80,
      avg_cs_per_min: -0.6,
      avg_kda_ratio: -0.6,
      avg_vision_score: -6,
    },
  },
  {
    id: "snowball-setup",
    badge: "스노우볼 세팅",
    title: "초중반 오브젝트 압박 구도",
    desc: "킬 격차 +6, 포탑 +2, 드래곤 +2, 공허유충 +2를 적용해 우세를 굳히는 흐름을 시뮬레이션합니다.",
    state: {
      ...INITIAL_STATE,
      duration_min: 18,
      kill_diff: 6,
      tower_diff: 2,
      dragon_diff: 2,
      voidgrub_diff: 2,
      avg_gold_per_min: 110,
      avg_cs_per_min: 0.8,
      avg_kda_ratio: 1.1,
      avg_vision_score: 8,
      kills_per_min: 0.4,
    },
  },
];

function formatSigned(val) {
  const num = Number(val ?? 0);
  if (Number.isNaN(num)) return "0";
  return num > 0 ? `+${num}` : `${num}`;
}

function buildPayloadState(matchState, linkedDraft = null) {
  const payload = {
    ...matchState,
    patch_major: "15",
  };
  if (linkedDraft?.draft) {
    payload.draft = linkedDraft.draft;
    payload.bans = linkedDraft.bans || {};
    payload.draft_win_rate = linkedDraft.draftWinRate ?? null;
  }
  return payload;
}

export default function App() {
  const [activeTab, setActiveTab] = useState("studio");
  const [side, setSide] = useState(null);
  const [matchState, setMatchState] = useState(INITIAL_STATE);
  const [draftInputs, setDraftInputs] = useState(() =>
    Object.fromEntries(Object.entries(INITIAL_STATE).map(([k, v]) => [k, String(v)]))
  );
  const [combo, setCombo] = useState(INITIAL_COMBO);
  const [showDurationSetting, setShowDurationSetting] = useState(false);

  // 4번 탭에서 이어온 밴픽 세션 상태 (1·2·3번 탭에서 공유)
  const [linkedDraftSession, setLinkedDraftSession] = useState(null);

  const [simResult, setSimResult] = useState(null);
  const [winHistory, setWinHistory] = useState([]);

  // 2번 탭 시나리오 슬롯 상태 (비교 카드 + 핵심 수치 수정/스냅샷 저장)
  const [selectedPresetId, setSelectedPresetId] = useState(SCENARIO_PRESETS[0].id);
  const [scenarioSlots, setScenarioSlots] = useState(() =>
    Object.fromEntries(SCENARIO_PRESETS.map((p) => [p.id, { ...p.state }]))
  );
  const [slotDraftState, setSlotDraftState] = useState(() => ({
    ...SCENARIO_PRESETS[0].state,
  }));
  const [slotSavedNotice, setSlotSavedNotice] = useState("");
  const [presetSimResult, setPresetSimResult] = useState(null);
  const [presetLoading, setPresetLoading] = useState(false);

  // 챔피언 조합 & 교체 시뮬레이션 상태
  const [champions, setChampions] = useState([]);
  const [koToKeyMap, setKoToKeyMap] = useState(() => new Map());
  const [draftTeam, setDraftTeam] = useState(INITIAL_DRAFT);
  const [bannedChamps, setBannedChamps] = useState(INITIAL_BANS);
  const [slotSearch, setSlotSearch] = useState(INITIAL_SLOT_SEARCH);
  const [draftSideFilter, setDraftSideFilter] = useState("all");
  const [swapSlot, setSwapSlot] = useState("b1_champ");
  const [draftSimResult, setDraftSimResult] = useState(null);
  const [draftLoading, setDraftLoading] = useState(false);

  // 03. 전술 인사이트 & 비교 로그 상태
  const [simLogs, setSimLogs] = useState([]);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const effectiveSide = side ?? "red";

  const championById = useMemo(() => {
    const map = new Map();
    for (const c of champions) {
      map.set(Number(c.champion_id), c);
    }
    return map;
  }, [champions]);

  const championByName = useMemo(() => {
    const map = new Map();
    for (const c of champions) {
      if (c.champion_name) {
        map.set(String(c.champion_name).trim(), c);
      }
    }
    return map;
  }, [champions]);

  const pickedChampionIds = useMemo(() => {
    const set = new Set();
    for (const { key } of DRAFT_SLOT_LABELS) {
      const val = Number(draftTeam[key]);
      if (!Number.isNaN(val) && val > 0) {
        set.add(val);
      }
    }
    return set;
  }, [draftTeam]);

  const bannedChampionIds = useMemo(() => {
    const set = new Set();
    for (const { key } of BAN_SLOT_LABELS) {
      const val = Number(bannedChamps[key]);
      if (!Number.isNaN(val) && val > 0) {
        set.add(val);
      }
    }
    return set;
  }, [bannedChamps]);

  const pickedSlotByChampId = useMemo(() => {
    const map = new Map();
    for (const slot of DRAFT_SLOT_LABELS) {
      const val = Number(draftTeam[slot.key]);
      if (!Number.isNaN(val) && val > 0) {
        map.set(val, slot);
      }
    }
    return map;
  }, [draftTeam]);

  const banSlotByChampId = useMemo(() => {
    const map = new Map();
    for (const slot of BAN_SLOT_LABELS) {
      const val = Number(bannedChamps[slot.key]);
      if (!Number.isNaN(val) && val > 0) {
        map.set(val, slot);
      }
    }
    return map;
  }, [bannedChamps]);

  const filteredSwapCandidates = useMemo(() => {
    const list = draftSimResult?.candidates || [];
    const currentSlotChampId = Number(draftTeam[swapSlot]);
    return list.filter((cand) => {
      const cid = Number(cand.champion_id);
      if (cid === currentSlotChampId) return false;
      if (pickedChampionIds.has(cid)) return false;
      if (bannedChampionIds.has(cid)) return false;
      return true;
    });
  }, [draftSimResult, draftTeam, swapSlot, pickedChampionIds, bannedChampionIds]);

  const isDraftComplete = useMemo(
    () =>
      DRAFT_SLOT_LABELS.every(
        ({ key }) => draftTeam[key] !== "" && draftTeam[key] !== null && draftTeam[key] !== undefined
      ),
    [draftTeam]
  );

  useEffect(() => {
    fetch(`${API_BASE}/api/champions`)
      .then((res) => res.json())
      .then((data) => {
        if (data?.ok && Array.isArray(data.champions) && data.champions.length > 0) {
          setChampions(data.champions);
        }
      })
      .catch(() => setChampions([]));
  }, []);

  // 한글 챔피언명 -> Data Dragon 공식 아이콘 파일 키 매핑 테이블 확보
  useEffect(() => {
    let active = true;
    fetch("https://ddragon.leagueoflegends.com/api/versions.json")
      .then((res) => res.json())
      .then((versions) => {
        const latest = Array.isArray(versions) && versions[0] ? versions[0] : "16.24.1";
        return fetch(`https://ddragon.leagueoflegends.com/cdn/${latest}/data/ko_KR/champion.json`);
      })
      .then((res) => res.json())
      .then((json) => {
        if (!active || !json?.data) return;
        const map = new Map();
        for (const [champKey, info] of Object.entries(json.data)) {
          if (info?.name) {
            map.set(String(info.name).trim(), champKey);
          }
        }
        setKoToKeyMap(map);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrorMsg("");

    fetch(`${API_BASE}/api/simulate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        side: effectiveSide,
        state: buildPayloadState(matchState, linkedDraftSession),
        combo,
      }),
    })
      .then(async (res) => {
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.detail || "시뮬레이션 요청 실패");
        }
        return res.json();
      })
      .then((data) => {
        if (!active) return;
        setSimResult(data);
        if (side !== null) {
          const anyCombo = Object.values(combo).some(Boolean);
          const nextRate = Number(anyCombo ? data.comboWinRate : data.selectedWinRate);
          if (!Number.isNaN(nextRate)) {
            setWinHistory((prev) => {
              const last = prev[prev.length - 1];
              if (last && Number(last.rate) === nextRate) return prev;
              const stepNum = last ? last.step + 1 : 1;
              return [...prev.slice(-7), { step: stepNum, rate: nextRate }];
            });
          }
        }
      })
      .catch((err) => {
        if (active) setErrorMsg(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [effectiveSide, matchState, linkedDraftSession, combo, side]);

  const activePreset = useMemo(
    () => SCENARIO_PRESETS.find((p) => p.id === selectedPresetId) || SCENARIO_PRESETS[0],
    [selectedPresetId]
  );

  const activeSlotState = useMemo(
    () => scenarioSlots[selectedPresetId] || activePreset.state,
    [scenarioSlots, selectedPresetId, activePreset]
  );

  useEffect(() => {
    const currentSlotData = scenarioSlots[selectedPresetId] || INITIAL_STATE;
    setSlotDraftState({ ...currentSlotData });
    setSlotSavedNotice("");
  }, [selectedPresetId, scenarioSlots]);

  useEffect(() => {
    if (activeTab !== "scenarios") return;
    let active = true;
    setPresetLoading(true);

    fetch(`${API_BASE}/api/simulate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        side: effectiveSide,
        state: buildPayloadState(
          {
            ...activeSlotState,
            RankName: matchState.RankName,
          },
          linkedDraftSession
        ),
        combo,
      }),
    })
      .then((res) => res.json())
      .then((data) => {
        if (active) setPresetSimResult(data);
      })
      .catch(() => {
        if (active) setPresetSimResult(null);
      })
      .finally(() => {
        if (active) setPresetLoading(false);
      });

    return () => {
      active = false;
    };
  }, [activeTab, effectiveSide, activeSlotState, matchState.RankName, linkedDraftSession, combo]);

  useEffect(() => {
    if (activeTab !== "draft" && activeTab !== "insights") return;
    if (!isDraftComplete) {
      setDraftSimResult(null);
      setDraftLoading(false);
      return;
    }

    let active = true;
    setDraftLoading(true);

    const numericDraft = Object.fromEntries(
      DRAFT_SLOT_LABELS.map(({ key }) => [key, Number(draftTeam[key])])
    );

    fetch(`${API_BASE}/api/simulate-draft`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        side: effectiveSide,
        rank_fk: 0,
        draft: numericDraft,
        swap_slot: swapSlot,
        top_n: 10,
      }),
    })
      .then(async (res) => {
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.detail || "챔피언 조합 시뮬레이션 실패");
        }
        return res.json();
      })
      .then((data) => {
        if (active) setDraftSimResult(data);
      })
      .catch(() => {
        if (active) setDraftSimResult(null);
      })
      .finally(() => {
        if (active) setDraftLoading(false);
      });

    return () => {
      active = false;
    };
  }, [activeTab, effectiveSide, draftTeam, swapSlot, isDraftComplete]);

  const hasActiveCombo = useMemo(
    () => Object.values(combo).some(Boolean),
    [combo]
  );

  const displayWinRate = useMemo(() => {
    if (!simResult) return null;
    return hasActiveCombo ? simResult.comboWinRate : simResult.selectedWinRate;
  }, [simResult, hasActiveCombo]);

  const topImprovement = useMemo(() => {
    if (!simResult?.improvements?.length) return null;
    return simResult.improvements[0];
  }, [simResult]);

  const maxGainPp = useMemo(() => {
    const list = simResult?.improvements || [];
    if (!list.length) return 1;
    const maxVal = Math.max(...list.map((i) => Math.max(0, Number(i.gainPp || 0))));
    return maxVal > 0 ? maxVal : 1;
  }, [simResult]);

  const trendChartData = useMemo(() => {
    if (winHistory.length < 2) return null;

    const svgW = 360;
    const svgH = 148;
    const leftPad = 36;
    const rightPad = 20;
    const topPad = 22;
    const bottomPad = 24;
    const plotW = svgW - leftPad - rightPad;
    const plotH = svgH - topPad - bottomPad;

    const rates = winHistory.map((d) => Number(d.rate));
    const minVal = Math.max(0, Math.floor((Math.min(...rates) - 5) / 5) * 5);
    const maxVal = Math.min(100, Math.ceil((Math.max(...rates) + 5) / 5) * 5);
    const span = Math.max(10, maxVal - minVal);

    const points = winHistory.map((item, idx) => {
      const val = Number(item.rate);
      const x =
        winHistory.length === 1
          ? leftPad + plotW / 2
          : leftPad + (idx / (winHistory.length - 1)) * plotW;
      const y = topPad + ((maxVal - val) / span) * plotH;
      return {
        ...item,
        x: Number(x.toFixed(1)),
        y: Number(y.toFixed(1)),
      };
    });

    const linePoints = points.map((p) => `${p.x},${p.y}`).join(" ");
    const first = points[0];
    const last = points[points.length - 1];
    const areaPoints = `${first.x},${topPad + plotH} ${linePoints} ${last.x},${topPad + plotH}`;

    const midVal = Math.round((maxVal + minVal) / 2);
    const ticks = [
      { label: `${maxVal}%`, y: topPad },
      { label: `${midVal}%`, y: topPad + plotH / 2 },
      { label: `${minVal}%`, y: topPad + plotH },
    ];

    const deltaPp = Number((Number(last.rate) - Number(first.rate)).toFixed(2));

    return {
      svgW,
      svgH,
      leftPad,
      plotW,
      topPad,
      plotH,
      points,
      linePoints,
      areaPoints,
      ticks,
      deltaPp,
    };
  }, [winHistory]);

  const syncAllState = (nextState) => {
    const cleanNext = {
      ...INITIAL_STATE,
      ...nextState,
    };
    delete cleanNext.patch_major;
    delete cleanNext.draft;
    delete cleanNext.bans;
    delete cleanNext.draft_win_rate;
    setMatchState(cleanNext);
    setDraftInputs(
      Object.fromEntries(Object.entries(cleanNext).map(([k, v]) => [k, String(v)]))
    );
  };

  const handleResetAll = () => {
    syncAllState(INITIAL_STATE);
    setCombo(INITIAL_COMBO);
    setWinHistory([]);
    setLinkedDraftSession(null);
    setSide(null);
  };

  const handleContinueToStudioFromDraft = () => {
    if (!isDraftComplete) return;

    const numericDraft = Object.fromEntries(
      DRAFT_SLOT_LABELS.map(({ key }) => [key, Number(draftTeam[key])])
    );
    const numericBans = Object.fromEntries(
      BAN_SLOT_LABELS.filter(({ key }) => Number(bannedChamps[key]) > 0).map(({ key }) => [
        key,
        Number(bannedChamps[key]),
      ])
    );

    const draftWinRate = draftSimResult?.selectedWinRate ?? null;

    setLinkedDraftSession({
      side: effectiveSide,
      draft: numericDraft,
      bans: numericBans,
      draftWinRate,
      blueWinRate: draftSimResult?.blueWinRate ?? 50,
      redWinRate: draftSimResult?.redWinRate ?? 50,
      linkedAt: new Date().toLocaleTimeString("ko-KR", {
        hour: "2-digit",
        minute: "2-digit",
      }),
    });

    if (side === null) {
      setSide(effectiveSide);
    }
    setActiveTab("studio");
  };

  const handleSliderChange = (key, rawVal) => {
    const num = Number(rawVal);
    if (Number.isNaN(num)) return;
    setMatchState((prev) => ({ ...prev, [key]: num }));
    setDraftInputs((prev) => ({ ...prev, [key]: String(num) }));
  };

  const handleNumberInputChange = (key, rawVal) => {
    setDraftInputs((prev) => ({ ...prev, [key]: rawVal }));
    if (rawVal.trim() === "" || rawVal === "-" || rawVal === ".") return;
    const num = Number(rawVal);
    if (!Number.isNaN(num)) {
      setMatchState((prev) => ({ ...prev, [key]: num }));
    }
  };

  const handleNumberInputBlur = (key, fallbackVal) => {
    const rawVal = draftInputs[key] ?? "";
    const num = Number(rawVal);
    if (rawVal.trim() === "" || Number.isNaN(num)) {
      setMatchState((prev) => ({ ...prev, [key]: fallbackVal }));
      setDraftInputs((prev) => ({ ...prev, [key]: String(fallbackVal) }));
    } else {
      setMatchState((prev) => ({ ...prev, [key]: num }));
      setDraftInputs((prev) => ({ ...prev, [key]: String(num) }));
    }
  };

  const updateTextField = (key, value) => {
    setMatchState((prev) => ({ ...prev, [key]: value }));
  };

  const toggleCombo = (key) => {
    setCombo((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSlotFieldChange = (key, rawVal) => {
    const num = Number(rawVal);
    setSlotDraftState((prev) => ({
      ...prev,
      [key]: Number.isNaN(num) ? 0 : num,
    }));
  };

  const handleSaveCurrentSlot = () => {
    const cleanSlot = { ...INITIAL_STATE, ...slotDraftState };
    setScenarioSlots((prev) => ({
      ...prev,
      [selectedPresetId]: cleanSlot,
    }));
    setSlotSavedNotice(`${activePreset.title} 수치가 저장되었습니다.`);
  };

  const handleSnapshotStudioToSlot = () => {
    const snap = { ...INITIAL_STATE, ...matchState };
    setSlotDraftState(snap);
    setScenarioSlots((prev) => ({
      ...prev,
      [selectedPresetId]: snap,
    }));
    setSlotSavedNotice(`1번 탭의 현재 수치를 ${activePreset.title}에 저장했습니다.`);
  };

  const handleResetCurrentSlot = () => {
    const resetVal = { ...INITIAL_STATE };
    setSlotDraftState(resetVal);
    setScenarioSlots((prev) => ({
      ...prev,
      [selectedPresetId]: resetVal,
    }));
    setSlotSavedNotice(`${activePreset.title}을 0으로 초기화했습니다.`);
  };

  const handleDraftSlotChange = (slotKey, champIdStr) => {
    if (champIdStr === "") {
      setDraftTeam((prev) => ({ ...prev, [slotKey]: "" }));
      return;
    }
    const cid = Number(champIdStr);
    if (Number.isNaN(cid)) return;

    const isTakenByOtherSlot = DRAFT_SLOT_LABELS.some(
      ({ key }) => key !== slotKey && Number(draftTeam[key]) === cid
    );
    if (isTakenByOtherSlot || bannedChampionIds.has(cid)) return;

    setDraftTeam((prev) => ({ ...prev, [slotKey]: cid }));
  };

  const handleBanSlotChange = (slotKey, champIdStr) => {
    if (champIdStr === "") {
      setBannedChamps((prev) => ({ ...prev, [slotKey]: "" }));
      return;
    }
    const cid = Number(champIdStr);
    if (Number.isNaN(cid)) return;

    const isBannedInOtherSlot = BAN_SLOT_LABELS.some(
      ({ key }) => key !== slotKey && Number(bannedChamps[key]) === cid
    );
    if (isBannedInOtherSlot || pickedChampionIds.has(cid)) return;

    setBannedChamps((prev) => ({ ...prev, [slotKey]: cid }));
  };

  const handleSlotSearchChange = (slotKey, keyword) => {
    setSlotSearch((prev) => ({ ...prev, [slotKey]: keyword }));
  };

  const handleResetDraft = () => {
    setDraftTeam(INITIAL_DRAFT);
    setBannedChamps(INITIAL_BANS);
    setSlotSearch(INITIAL_SLOT_SEARCH);
    setLinkedDraftSession(null);
  };

  const applyCandidateSwap = (newChampId) => {
    const cid = Number(newChampId);
    if (Number.isNaN(cid) || cid <= 0) return;
    const isTakenByOtherSlot = DRAFT_SLOT_LABELS.some(
      ({ key }) => key !== swapSlot && Number(draftTeam[key]) === cid
    );
    if (isTakenByOtherSlot || bannedChampionIds.has(cid)) return;

    setDraftTeam((prev) => ({ ...prev, [swapSlot]: cid }));
  };

  const applySituationTemplate = (template) => {
    syncAllState({
      ...template.state,
      RankName: matchState.RankName,
    });
    setActiveTab("studio");
  };

  const handleSaveCurrentLog = () => {
    const currentWin = displayWinRate ?? simResult?.selectedWinRate ?? 50;
    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: new Date().toLocaleTimeString("ko-KR", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      }),
      side: effectiveSide.toUpperCase(),
      rank: matchState.RankName,
      winRate: currentWin,
      comboWinRate: simResult?.comboWinRate ?? currentWin,
      topAction: topImprovement?.action || "-",
      state: { ...matchState },
      linkedDraft: linkedDraftSession ? { ...linkedDraftSession } : null,
    };
    setSimLogs((prev) => [entry, ...prev].slice(0, 8));
  };

  const handleLoadLog = (log) => {
    setSide(log.side.toLowerCase());
    syncAllState(log.state);
    setLinkedDraftSession(log.linkedDraft ? { ...log.linkedDraft } : null);
    setActiveTab("studio");
  };

  const renderLinkedDraftBanner = (contextLabel = "연동된 밴픽 조합") => {
    if (!linkedDraftSession) return null;

    return (
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "12px",
          padding: "10px 14px",
          marginBottom: "14px",
          borderRadius: "12px",
          backgroundColor: "rgba(15, 23, 42, 0.72)",
          border: "1px solid rgba(56, 189, 248, 0.3)",
        }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px" }}>
          <span className="studio-subtitle" style={{ color: "#38bdf8", fontWeight: 700 }}>
            {contextLabel} ({linkedDraftSession.linkedAt})
          </span>
          {linkedDraftSession.draftWinRate !== null && (
            <span className="studio-subtitle">
              · 사전 승률 {linkedDraftSession.draftWinRate}%
            </span>
          )}
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px" }}>
            {DRAFT_SLOT_LABELS.map((slot) => {
              const cid = Number(linkedDraftSession.draft[slot.key]);
              const champ = championById.get(cid);
              if (!champ) return null;
              return (
                <span
                  key={slot.key}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "5px",
                    padding: "2px 8px 2px 3px",
                    borderRadius: "999px",
                    fontSize: "11.5px",
                    backgroundColor:
                      slot.side === "blue"
                        ? "rgba(56, 189, 248, 0.16)"
                        : "rgba(248, 113, 113, 0.16)",
                    border:
                      slot.side === "blue"
                        ? "1px solid rgba(56, 189, 248, 0.35)"
                        : "1px solid rgba(248, 113, 113, 0.35)",
                    color: "#f8fafc",
                  }}
                >
                  {renderChampionAvatar(champ, 20, { borderRadius: "999px" })}
                  <span>{champ.champion_name}</span>
                </span>
              );
            })}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <button
            type="button"
            onClick={() => setActiveTab("draft")}
            className="duration-toggle"
          >
            조합 수정하기
          </button>
          <button
            type="button"
            onClick={() => setLinkedDraftSession(null)}
            className="reset-btn"
          >
            연동 해제
          </button>
        </div>
      </div>
    );
  };

  const renderChampionAvatar = (champObj, size = 36, extraStyle = {}) => {
    const candidates = getChampionIconCandidates(champObj, koToKeyMap);
    if (!candidates.length) return null;

    return (
      <img
        key={candidates.join("|")}
        src={candidates[0]}
        alt={champObj?.champion_name || "champion"}
        width={size}
        height={size}
        loading="lazy"
        data-candidate-idx="0"
        onError={(e) => {
          const img = e.currentTarget;
          const nextIdx = Number(img.dataset.candidateIdx || "0") + 1;
          if (nextIdx < candidates.length) {
            img.dataset.candidateIdx = String(nextIdx);
            img.src = candidates[nextIdx];
            return;
          }
          img.style.display = "none";
        }}
        style={{
          width: `${size}px`,
          height: `${size}px`,
          borderRadius: "8px",
          objectFit: "cover",
          border: "1px solid rgba(148, 163, 184, 0.45)",
          flexShrink: 0,
          backgroundColor: "#0f172a",
          ...extraStyle,
        }}
      />
    );
  };

  const renderSlotSelect = ({ key, label }) => {
    const query = String(slotSearch[key] || "").trim().toLowerCase();
    const selectedId = Number(draftTeam[key]);

    const filteredChampions = query
      ? champions.filter((c) => {
          const isSelected = !Number.isNaN(selectedId) && Number(c.champion_id) === selectedId;
          if (isSelected) return true;
          const ko = String(c.champion_name || "").toLowerCase();
          const en = String(c.champion_name_en || "").toLowerCase();
          return ko.includes(query) || en.includes(query);
        })
      : champions;

    return (
      <div key={key} className="field-label">
        <span>{label}</span>
        <input
          type="text"
          value={slotSearch[key] || ""}
          onChange={(e) => handleSlotSearchChange(key, e.target.value)}
          placeholder="챔피언 검색..."
          aria-label={`${label} 챔피언 검색`}
          className="number-input"
          style={{ width: "100%", textAlign: "left", marginTop: "6px", marginBottom: "6px" }}
        />
        <select
          value={draftTeam[key]}
          onChange={(e) => handleDraftSlotChange(key, e.target.value)}
          className="select-input"
        >
          <option value="">
            {query ? `검색 결과 (${filteredChampions.length}명)` : "챔피언 선택"}
          </option>
          {filteredChampions.map((c) => {
            const cid = Number(c.champion_id);
            const ownerSlot = cid !== selectedId ? pickedSlotByChampId.get(cid) : null;
            const banSlot = cid !== selectedId ? banSlotByChampId.get(cid) : null;
            const isDisabled = Boolean(ownerSlot || banSlot);

            let optionLabel = c.champion_name;
            if (banSlot) {
              optionLabel = `${c.champion_name} (밴됨 · ${banSlot.shortLabel})`;
            } else if (ownerSlot) {
              optionLabel = `${c.champion_name} (${ownerSlot.shortLabel} 선택됨)`;
            }

            return (
              <option key={c.champion_id} value={c.champion_id} disabled={isDisabled}>
                {optionLabel}
              </option>
            );
          })}
        </select>
      </div>
    );
  };

  const renderBanSelect = ({ key, label }) => {
    const selectedId = Number(bannedChamps[key]);

    return (
      <div key={key} className="field-label">
        <span style={{ display: "block", marginBottom: "6px", fontSize: "11.5px" }}>
          {label}
        </span>
        <select
          value={bannedChamps[key]}
          onChange={(e) => handleBanSlotChange(key, e.target.value)}
          className="select-input"
        >
          <option value="">밴 없음</option>
          {champions.map((c) => {
            const cid = Number(c.champion_id);
            const banOwner = cid !== selectedId ? banSlotByChampId.get(cid) : null;
            const pickOwner = cid !== selectedId ? pickedSlotByChampId.get(cid) : null;
            const isDisabled = Boolean(banOwner || pickOwner);

            let optionLabel = c.champion_name;
            if (banOwner) {
              optionLabel = `${c.champion_name} (${banOwner.shortLabel} 밴됨)`;
            } else if (pickOwner) {
              optionLabel = `${c.champion_name} (${pickOwner.shortLabel} 픽됨)`;
            }

            return (
              <option key={c.champion_id} value={c.champion_id} disabled={isDisabled}>
                {optionLabel}
              </option>
            );
          })}
        </select>
      </div>
    );
  };

  const renderSideStatusBlock = (sideKey) => {
    const isBlue = sideKey === "blue";
    const pickSlots = isBlue ? BLUE_DRAFT_SLOTS : RED_DRAFT_SLOTS;
    const banSlots = isBlue ? BLUE_BAN_SLOTS : RED_BAN_SLOTS;

    return (
      <div
        key={sideKey}
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "8px",
          flex: 1,
          minWidth: 0,
        }}
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
            gap: "6px",
          }}
        >
          {pickSlots.map((slot) => {
            const cid = Number(draftTeam[slot.key]);
            const champ = !Number.isNaN(cid) && cid > 0 ? championById.get(cid) : null;
            return (
              <span
                key={slot.key}
                title={`${slot.label}: ${champ ? champ.champion_name : "미선택"}`}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: champ ? "7px" : "4px",
                  padding: champ ? "5px 8px" : "7px 6px",
                  minHeight: champ ? "38px" : "34px",
                  borderRadius: "999px",
                  fontSize: champ ? "12.5px" : "11px",
                  fontWeight: champ ? "600" : "400",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  border: isBlue
                    ? "1px solid rgba(56, 189, 248, 0.35)"
                    : "1px solid rgba(248, 113, 113, 0.35)",
                  backgroundColor: champ
                    ? isBlue
                      ? "rgba(56, 189, 248, 0.16)"
                      : "rgba(248, 113, 113, 0.16)"
                    : "rgba(15, 23, 42, 0.5)",
                  color: champ ? "#f8fafc" : "#94a3b8",
                }}
              >
                {champ ? (
                  <>
                    {renderChampionAvatar(champ, 28, { borderRadius: "999px" })}
                    <span>{champ.champion_name}</span>
                  </>
                ) : (
                  <>
                    <strong>{slot.shortLabel}</strong>
                    <span>미선택</span>
                  </>
                )}
              </span>
            );
          })}
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
            gap: "6px",
          }}
        >
          {banSlots.map((slot) => {
            const cid = Number(bannedChamps[slot.key]);
            const champ = !Number.isNaN(cid) && cid > 0 ? championById.get(cid) : null;
            return (
              <span
                key={slot.key}
                title={`${slot.label}: ${champ ? `${champ.champion_name} (밴)` : "밴 없음"}`}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: champ ? "7px" : "4px",
                  padding: champ ? "5px 8px" : "7px 6px",
                  minHeight: champ ? "38px" : "34px",
                  borderRadius: "999px",
                  fontSize: champ ? "12.5px" : "11px",
                  fontWeight: champ ? "600" : "400",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  border: "1px solid rgba(148, 163, 184, 0.32)",
                  backgroundColor: champ
                    ? "rgba(239, 68, 68, 0.18)"
                    : "rgba(15, 23, 42, 0.35)",
                  color: champ ? "#fca5a5" : "#64748b",
                }}
              >
                {champ ? (
                  <>
                    {renderChampionAvatar(champ, 28, {
                      borderRadius: "999px",
                      filter: "grayscale(65%) brightness(0.8)",
                    })}
                    <span>{champ.champion_name}</span>
                  </>
                ) : (
                  <>
                    <strong>{slot.shortLabel}</strong>
                    <span>밴 없음</span>
                  </>
                )}
              </span>
            );
          })}
        </div>
      </div>
    );
  };

  const lineStroke = side === "blue" ? "#38bdf8" : "#22d3ee";

  const baseBlue = Number(simResult?.blueWinRate ?? 50);
  const baseRed = Number(simResult?.redWinRate ?? 50);
  let shownBlue = baseBlue;
  let shownRed = baseRed;

  if (side !== null && simResult && hasActiveCombo && displayWinRate !== null) {
    const comboVal = Number(displayWinRate);
    if (side === "blue") {
      shownBlue = comboVal;
      shownRed = Number(Math.max(0, 100 - comboVal).toFixed(2));
    } else {
      shownRed = comboVal;
      shownBlue = Number(Math.max(0, 100 - comboVal).toFixed(2));
    }
  }

  const totalRate = Math.max(0.0001, shownBlue + shownRed);
  const blueBarPct = side === null ? 50 : (shownBlue / totalRate) * 100;
  const redBarPct = side === null ? 50 : (shownRed / totalRate) * 100;

  return (
    <div className="studio-shell">
      <div className="studio-glow" />

      <div className="studio-container">
        <header className="studio-header">
          <div>
            <div>
              <span className="studio-badge">NEXUSLAB WIN ENGINE</span>
            </div>
            <h1 className="studio-title">NexusLab</h1>
          </div>

          <div className="header-controls">
            <div className="orbit-selector-card" role="group" aria-label="기준 진영 선택">
              <span className="orbit-selector-label">기준 진영</span>
              <div className="orbit-switch">
                <button
                  type="button"
                  onClick={() => setSide("blue")}
                  className={`orbit-btn orbit-btn--blue ${
                    side === "blue" ? "orbit-btn--blue-active" : ""
                  }`}
                >
                  <span className="orbit-dot" aria-hidden="true" />
                  BLUE ORBIT
                </button>
                <button
                  type="button"
                  onClick={() => setSide("red")}
                  className={`orbit-btn orbit-btn--red ${
                    side === "red" ? "orbit-btn--red-active" : ""
                  }`}
                >
                  <span className="orbit-dot" aria-hidden="true" />
                  RED ORBIT
                </button>
              </div>
            </div>
          </div>
        </header>

        <nav className="mode-tabs" aria-label="시뮬레이션 탭">
          <button
            type="button"
            onClick={() => setActiveTab("studio")}
            className={`mode-tab-btn ${activeTab === "studio" ? "mode-tab-btn--active" : ""}`}
          >
            01. 전장 콤보 스튜디오
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("scenarios")}
            className={`mode-tab-btn ${activeTab === "scenarios" ? "mode-tab-btn--active" : ""}`}
          >
            02. 시나리오 프리셋 & 비교
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("insights")}
            className={`mode-tab-btn ${activeTab === "insights" ? "mode-tab-btn--active" : ""}`}
          >
            03. 전술 인사이트 & 비교 로그
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("draft")}
            className={`mode-tab-btn ${activeTab === "draft" ? "mode-tab-btn--active" : ""}`}
          >
            04. 챔피언 조합 & 교체 시뮬레이션
          </button>
        </nav>

        {errorMsg && <div className="error-banner">{errorMsg}</div>}

        {activeTab === "studio" && (
          <main className="studio-stacked-layout">
            <section className="studio-panel">
              <div className="panel-header">
                <h2 className="panel-heading">01. Match Parameters</h2>
                <div className="panel-header-actions">
                  <button
                    type="button"
                    onClick={() => setShowDurationSetting((prev) => !prev)}
                    className="duration-toggle"
                  >
                    {showDurationSetting ? "경기 시간 숨기기" : "경기 시간 상세 설정"}
                  </button>
                  <button
                    type="button"
                    onClick={handleResetAll}
                    className="reset-btn"
                  >
                    초기화
                  </button>
                </div>
              </div>

              {renderLinkedDraftBanner("연동된 밴픽 조합")}

              <div className="param-grid-horizontal">
                <div className="param-card">
                  <div className="param-card__top">
                    <span className="param-card__name">티어 (RankName)</span>
                  </div>
                  <select
                    value={matchState.RankName}
                    onChange={(e) => updateTextField("RankName", e.target.value)}
                    className="select-input select-input--compact"
                  >
                    {[
                      "Iron",
                      "Bronze",
                      "Silver",
                      "Gold",
                      "Platinum",
                      "Emerald",
                      "Diamond",
                      "Master",
                      "Grandmaster",
                      "Challenger",
                    ].map((tier) => (
                      <option key={tier} value={tier}>
                        {tier}
                      </option>
                    ))}
                  </select>
                </div>

                {PARAMETER_FIELDS.map(({ key, label, min, max, step }) => {
                  const sliderVal = Math.min(max, Math.max(min, matchState[key]));
                  return (
                    <div key={key} className="param-card">
                      <div className="param-card__top">
                        <span className="param-card__name">{label}</span>
                        <input
                          type="number"
                          step={step}
                          value={draftInputs[key] ?? ""}
                          onChange={(e) => handleNumberInputChange(key, e.target.value)}
                          onBlur={() => handleNumberInputBlur(key, INITIAL_STATE[key])}
                          className="number-input"
                        />
                      </div>
                      <input
                        type="range"
                        min={min}
                        max={max}
                        step={step}
                        value={sliderVal}
                        onChange={(e) => handleSliderChange(key, e.target.value)}
                        className="range-slider"
                      />
                    </div>
                  );
                })}

                {showDurationSetting && (
                  <div className="param-card">
                    <div className="param-card__top">
                      <span className="param-card__name">경기 시간 (분)</span>
                      <input
                        type="number"
                        step={0.5}
                        value={draftInputs.duration_min ?? ""}
                        onChange={(e) => handleNumberInputChange("duration_min", e.target.value)}
                        onBlur={() =>
                          handleNumberInputBlur("duration_min", INITIAL_STATE.duration_min)
                        }
                        className="number-input"
                      />
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={60}
                      step={0.5}
                      value={Math.min(60, Math.max(0, matchState.duration_min))}
                      onChange={(e) => handleSliderChange("duration_min", e.target.value)}
                      className="range-slider"
                    />
                  </div>
                )}
              </div>
            </section>

            <div className="studio-bottom-grid">
              <section className="studio-panel core-panel">
                <div>
                  <div className="panel-header">
                    <h2 className="panel-heading">02. Win Orbit Core</h2>
                    <span className="studio-subtitle">{loading ? "계산 중..." : "실시간 반영"}</span>
                  </div>

                  <div className="win-box">
                    <p className="win-box__side">
                      {side === null
                        ? "SELECT BLUE OR RED ORBIT"
                        : side === "blue"
                        ? hasActiveCombo
                          ? "BLUE SIDE COMBO WIN PROBABILITY"
                          : "BLUE SIDE WIN PROBABILITY"
                        : hasActiveCombo
                        ? "RED SIDE COMBO WIN PROBABILITY"
                        : "RED SIDE WIN PROBABILITY"}
                    </p>
                    <p className="win-box__rate">
                      {side === null
                        ? "--.-%"
                        : displayWinRate !== null
                        ? `${displayWinRate}%`
                        : "--.-%"}
                    </p>
                    <p className="win-box__combo">
                      {side === null
                        ? "상단에서 BLUE ORBIT 또는 RED ORBIT을 선택하세요"
                        : !simResult
                        ? "시뮬레이션 결과 대기 중"
                        : hasActiveCombo
                        ? `기본 승률 ${simResult.selectedWinRate}% → 콤보 적용 +${simResult.comboGainPp}%p`
                        : `콤보 적용 예상 승률: ${simResult.comboWinRate}% (+${simResult.comboGainPp}%p)`}
                    </p>
                  </div>

                  <div className="balance-wrap">
                    <div className="balance-labels">
                      <span className="balance-blue">BLUE {shownBlue}%</span>
                      <span className="balance-red">RED {shownRed}%</span>
                    </div>
                    <div className="balance-track">
                      <div
                        className="balance-fill--blue"
                        style={{ width: `${blueBarPct}%` }}
                      />
                      <div
                        className="balance-fill--red"
                        style={{ width: `${redBarPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="chart-card">
                  <div className="chart-card__header">
                    <h3 className="chart-card__title">승률 변화 추이 그래프</h3>
                    <span className="chart-card__meta">
                      {trendChartData
                        ? `시작→현재 ${trendChartData.deltaPp >= 0 ? `+${trendChartData.deltaPp}` : trendChartData.deltaPp}%p (${winHistory.length}단계)`
                        : "조정 대기 중"}
                    </span>
                  </div>
                  {trendChartData ? (
                    <svg
                      viewBox={`0 0 ${trendChartData.svgW} ${trendChartData.svgH}`}
                      className="win-trend-svg"
                      role="img"
                      aria-label="승률 변화 추이"
                    >
                      <defs>
                        <linearGradient id="winAreaGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={lineStroke} stopOpacity="0.28" />
                          <stop offset="100%" stopColor={lineStroke} stopOpacity="0.0" />
                        </linearGradient>
                      </defs>

                      {trendChartData.ticks.map((tick) => (
                        <g key={tick.label}>
                          <line
                            x1={trendChartData.leftPad}
                            y1={tick.y}
                            x2={trendChartData.leftPad + trendChartData.plotW}
                            y2={tick.y}
                            stroke="rgba(148,163,184,0.18)"
                            strokeDasharray="3 3"
                          />
                          <text
                            x={trendChartData.leftPad - 6}
                            y={tick.y + 3}
                            textAnchor="end"
                            fill="#94a3b8"
                            fontSize="9.5"
                            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                          >
                            {tick.label}
                          </text>
                        </g>
                      ))}

                      <polygon
                        points={trendChartData.areaPoints}
                        fill="url(#winAreaGrad)"
                      />

                      <polyline
                        fill="none"
                        stroke={lineStroke}
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points={trendChartData.linePoints}
                      />

                      {trendChartData.points.map((pt, idx) => {
                        const isLast = idx === trendChartData.points.length - 1;
                        const labelY = pt.y > trendChartData.topPad + 14 ? pt.y - 8 : pt.y + 14;
                        return (
                          <g key={`${pt.step}-${pt.rate}`}>
                            <circle
                              cx={pt.x}
                              cy={pt.y}
                              r={isLast ? "4.2" : "3.2"}
                              fill="#ffffff"
                              stroke={lineStroke}
                              strokeWidth="1.8"
                            />
                            <text
                              x={pt.x}
                              y={labelY}
                              textAnchor="middle"
                              fill={isLast ? "#ffffff" : "#cbd5e1"}
                              fontSize="9.5"
                              fontWeight={isLast ? "700" : "500"}
                              fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                            >
                              {pt.rate}%
                            </text>
                            <text
                              x={pt.x}
                              y={trendChartData.svgH - 6}
                              textAnchor="middle"
                              fill="#94a3b8"
                              fontSize="9"
                              fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                            >
                              #{pt.step}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  ) : (
                    <p className="combo-desc" style={{ margin: 0 }}>
                      진영을 선택한 뒤 슬라이더·수치·콤보를 2번 이상 변경하면 승률 변화 그래프가 표시됩니다.
                    </p>
                  )}
                </div>

                {topImprovement && (
                  <div className="boost-card">
                    <span className="boost-card__tag">TOP BOOST SIGNAL</span>
                    <p className="boost-card__title">{topImprovement.action}</p>
                    <p className="boost-card__desc">
                      승률 {topImprovement.newWinRate}% 도달 (+{topImprovement.gainPp}%p 상승)
                    </p>
                  </div>
                )}
              </section>

              <section className="studio-panel combo-panel">
                <div>
                  <h2 className="panel-heading">03. Combo & Boost Matrix</h2>
                  <p className="combo-desc">
                    함께 끌어올릴 목표 변수를 선택해 콤보 승률을 확인하세요.
                  </p>

                  <div className="combo-chips">
                    {[
                      ["dragon", "드래곤 +1"],
                      ["tower", "포탑 +1"],
                      ["grub", "공허유충 +1"],
                      ["gold", "분당골드 +30"],
                      ["vision", "시야 +5"],
                      ["kill", "킬격차 +3"],
                    ].map(([key, label]) => {
                      const active = combo[key];
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => toggleCombo(key)}
                          className={`combo-chip ${active ? "combo-chip--active" : ""}`}
                        >
                          {active ? "✓ " : "+ "}
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="chart-card">
                  <div className="chart-card__header">
                    <h3 className="chart-card__title">변수별 승률 상승폭 그래프</h3>
                    <span className="chart-card__meta">단일 개선 기준 (+%p)</span>
                  </div>
                  <div className="boost-bar-list">
                    {(simResult?.improvements || []).slice(0, 6).map((item) => {
                      const ratio = Math.min(100, Math.max(0, (Number(item.gainPp || 0) / maxGainPp) * 100));
                      return (
                        <div key={item.action} className="boost-bar-row">
                          <span className="boost-bar-row__label">{item.action}</span>
                          <div className="boost-bar-row__track">
                            <div
                              className="boost-bar-row__fill"
                              style={{ width: `${ratio}%` }}
                            />
                          </div>
                          <span className="boost-bar-row__val">+{item.gainPp}%p</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <h3 className="rank-list-title">단일 변수 승률 상승 순위</h3>
                  <div className="rank-list">
                    {(simResult?.improvements || []).map((item, idx) => (
                      <div key={item.action} className="rank-item">
                        <div>
                          <span className="rank-item__index">#{idx + 1}</span>
                          <span>{item.action}</span>
                        </div>
                        <div className="rank-item__score">
                          <span>{item.newWinRate}%</span>
                          <span className="rank-item__gain">(+{item.gainPp}%p)</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            </div>
          </main>
        )}

        {activeTab === "scenarios" && (
          <main className="tab-single-grid">
            <section className="studio-panel">
              <div className="panel-header">
                <h2 className="panel-heading">시나리오 슬롯 비교 (A ~ D)</h2>
                <span className="studio-subtitle">
                  기준 티어: {matchState.RankName}
                  {linkedDraftSession ? " · 밴픽 연동 반영 중" : ""}
                </span>
              </div>

              {renderLinkedDraftBanner("시나리오에 반영 중인 밴픽 조합")}

              <div className="preset-grid">
                {SCENARIO_PRESETS.map((preset) => {
                  const slotData = scenarioSlots[preset.id] || preset.state;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setSelectedPresetId(preset.id)}
                      className={`preset-card ${
                        preset.id === selectedPresetId ? "preset-card--active" : ""
                      }`}
                    >
                      <div className="preset-card__title">{preset.title}</div>
                      <p className="preset-card__desc">{preset.desc}</p>
                      <div className="studio-subtitle" style={{ marginTop: "8px" }}>
                        킬 {formatSigned(slotData.kill_diff)} · 골드 {formatSigned(slotData.avg_gold_per_min)} · 용 {formatSigned(slotData.dragon_diff)} · 포탑 {formatSigned(slotData.tower_diff)}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="compare-box">
                <div className="panel-header">
                  <div>
                    <h3 className="rank-list-title">현재 스튜디오 vs {activePreset.title}</h3>
                    <p className="combo-desc">
                      {slotSavedNotice ||
                        "1번 탭 수치를 스냅샷으로 저장하거나 핵심 격차만 간단히 수정해 비교하세요."}
                    </p>
                  </div>
                  <div className="panel-header-actions">
                    <button
                      type="button"
                      onClick={handleSnapshotStudioToSlot}
                      className="duration-toggle"
                    >
                      1번 탭 현재 수치로 저장
                    </button>
                    <button
                      type="button"
                      onClick={handleResetCurrentSlot}
                      className="reset-btn"
                    >
                      0으로 초기화
                    </button>
                  </div>
                </div>

                <div className="param-grid-horizontal" style={{ marginTop: "12px" }}>
                  {SCENARIO_QUICK_FIELDS.map(({ key, label, step }) => (
                    <div key={key} className="param-card">
                      <div className="param-card__top">
                        <span className="param-card__name">{label}</span>
                        <input
                          type="number"
                          step={step}
                          value={slotDraftState[key] ?? 0}
                          onChange={(e) => handleSlotFieldChange(key, e.target.value)}
                          className="number-input"
                        />
                      </div>
                    </div>
                  ))}
                  <div
                    className="param-card"
                    style={{ display: "flex", alignItems: "center", justifyContent: "center" }}
                  >
                    <button
                      type="button"
                      onClick={handleSaveCurrentSlot}
                      className="primary-action-btn"
                      style={{ width: "100%" }}
                    >
                      핵심 값 반영하기
                    </button>
                  </div>
                </div>

                <div className="compare-metrics" style={{ marginTop: "14px" }}>
                  <div className="compare-stat">
                    <span className="compare-stat__label">현재 설정 승률 (1번 탭)</span>
                    <strong className="compare-stat__value">
                      {side === null
                        ? "--.-%"
                        : displayWinRate !== null
                        ? `${displayWinRate}%`
                        : "--.-%"}
                    </strong>
                  </div>
                  <div className="compare-stat">
                    <span className="compare-stat__label">{activePreset.title} 예상 승률</span>
                    <strong className="compare-stat__value compare-stat__value--cyan">
                      {presetLoading
                        ? "계산 중..."
                        : presetSimResult
                        ? `${presetSimResult.selectedWinRate}%`
                        : "--.-%"}
                    </strong>
                  </div>
                  <div className="compare-stat">
                    <span className="compare-stat__label">{activePreset.title} 콤보 승률</span>
                    <strong className="compare-stat__value compare-stat__value--emerald">
                      {presetSimResult ? `${presetSimResult.comboWinRate}%` : "--.-%"}
                    </strong>
                  </div>
                </div>

                <div className="compare-actions">
                  <button
                    type="button"
                    onClick={() => {
                      syncAllState({
                        ...activeSlotState,
                        RankName: matchState.RankName,
                      });
                      setActiveTab("studio");
                    }}
                    className="primary-action-btn"
                  >
                    이 슬롯을 스튜디오에 불러오기
                  </button>
                </div>
              </div>
            </section>
          </main>
        )}

        {activeTab === "insights" && (
          <main className="studio-stacked-layout">
            <section className="studio-panel">
              <div className="panel-header">
                <h2 className="panel-heading">1. 역전 / 스노우볼 상황 세팅</h2>
                <span className="studio-subtitle">
                  {linkedDraftSession ? "연동 밴픽 유지한 채 상황 세팅" : "기본 인게임 상황 세팅"}
                </span>
              </div>

              {renderLinkedDraftBanner("인사이트에 연동 중인 밴픽 조합")}

              <div className="preset-grid" style={{ marginBottom: 0 }}>
                {SITUATION_TEMPLATES.map((tpl) => (
                  <div key={tpl.id} className="preset-card">
                    <span className="studio-subtitle">{tpl.badge}</span>
                    <div className="preset-card__title" style={{ marginTop: "4px" }}>
                      {tpl.title}
                    </div>
                    <p className="preset-card__desc">{tpl.desc}</p>
                    <div className="compare-actions" style={{ marginTop: "10px" }}>
                      <button
                        type="button"
                        onClick={() => applySituationTemplate(tpl)}
                        className="primary-action-btn"
                      >
                        상황 적용 후 스튜디오 이동
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <div className="studio-bottom-grid">
              <section className="studio-panel combo-panel">
                <div>
                  <div className="panel-header">
                    <h2 className="panel-heading">2. 시뮬레이션 비교 로그</h2>
                    <button
                      type="button"
                      onClick={handleSaveCurrentLog}
                      className="primary-action-btn"
                    >
                      현재 결과 저장
                    </button>
                  </div>
                  <p className="combo-desc">
                    저장한 시뮬레이션 결과를 클릭하면 당시 수치와 밴픽 연동 상태를 스튜디오에 바로 불러옵니다.
                  </p>
                </div>

                <div className="rank-list">
                  {simLogs.length === 0 ? (
                    <div className="rank-item">
                      <span>아직 저장된 비교 로그가 없습니다. 현재 결과를 저장해 보세요.</span>
                    </div>
                  ) : (
                    simLogs.map((log, idx) => (
                      <button
                        key={log.id}
                        type="button"
                        onClick={() => handleLoadLog(log)}
                        className="rank-item"
                        style={{ width: "100%", cursor: "pointer", textAlign: "left" }}
                      >
                        <div>
                          <span className="rank-item__index">#{idx + 1}</span>
                          <span>
                            [{log.side} · {log.rank}] 킬 {log.state.kill_diff >= 0 ? `+${log.state.kill_diff}` : log.state.kill_diff} / 골드 {log.state.avg_gold_per_min >= 0 ? `+${log.state.avg_gold_per_min}` : log.state.avg_gold_per_min}
                            {log.linkedDraft ? " · [밴픽 연동]" : ""}
                          </span>
                          <span className="studio-subtitle"> · {log.createdAt}</span>
                        </div>
                        <div className="rank-item__score">
                          <span>{log.winRate}%</span>
                          <span className="rank-item__gain">불러오기</span>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </section>

              <section className="studio-panel combo-panel">
                <div>
                  <div className="panel-header">
                    <h2 className="panel-heading">3. 밴픽 카운터 / 교체 체크</h2>
                    <span className="studio-subtitle">
                      {!isDraftComplete
                        ? "10인 미완성"
                        : draftLoading
                        ? "분석 중..."
                        : `${effectiveSide.toUpperCase()} 기준`}
                    </span>
                  </div>
                  <p className="combo-desc">
                    선택한 교체 슬롯({DRAFT_SLOT_LABELS.find((s) => s.key === swapSlot)?.label || swapSlot}) 기준 상위 추천 픽입니다.
                  </p>
                </div>

                <div className="rank-list">
                  {!isDraftComplete ? (
                    <div className="rank-item">
                      <span>04번 탭에서 BLUE·RED 10인 조합을 채우면 추천 픽이 표시됩니다.</span>
                    </div>
                  ) : (
                    filteredSwapCandidates.slice(0, 5).map((cand, idx) => {
                      const matchedChamp =
                        championById.get(Number(cand.champion_id)) ||
                        championByName.get(String(cand.champion_name || "").trim()) ||
                        cand;
                      return (
                        <button
                          key={cand.champion_id}
                          type="button"
                          onClick={() => {
                            applyCandidateSwap(cand.champion_id);
                            setActiveTab("draft");
                          }}
                          className="rank-item"
                          style={{ width: "100%", cursor: "pointer", textAlign: "left" }}
                        >
                          <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
                            <span className="rank-item__index">#{idx + 1}</span>
                            {renderChampionAvatar(matchedChamp, 34)}
                            <span>{cand.champion_name}</span>
                          </div>
                          <div className="rank-item__score">
                            <span>{cand.selectedWinRate}%</span>
                            <span className="rank-item__gain">
                              ({cand.gainPp >= 0 ? `+${cand.gainPp}` : cand.gainPp}%p)
                            </span>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </section>
            </div>
          </main>
        )}

        {activeTab === "draft" && (
          <main className="studio-stacked-layout">
            <section className="studio-panel">
              <div className="panel-header">
                <h2 className="panel-heading">01. 진영별 밴 & 챔피언 선택</h2>
                <div className="panel-header-actions">
                  <span className="studio-subtitle">
                    픽 {pickedChampionIds.size} / {DRAFT_SLOT_LABELS.length} · 밴 {bannedChampionIds.size} / {BAN_SLOT_LABELS.length}
                  </span>
                  <div className="draft-filter-bar draft-filter-bar--inline">
                    <button
                      type="button"
                      onClick={() => setDraftSideFilter("all")}
                      className={`draft-filter-btn ${
                        draftSideFilter === "all" ? "draft-filter-btn--active" : ""
                      }`}
                    >
                      전체 (10인)
                    </button>
                    <button
                      type="button"
                      onClick={() => setDraftSideFilter("blue")}
                      className={`draft-filter-btn ${
                        draftSideFilter === "blue" ? "draft-filter-btn--blue" : ""
                      }`}
                    >
                      BLUE (5인)
                    </button>
                    <button
                      type="button"
                      onClick={() => setDraftSideFilter("red")}
                      className={`draft-filter-btn ${
                        draftSideFilter === "red" ? "draft-filter-btn--red" : ""
                      }`}
                    >
                      RED (5인)
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleResetDraft}
                    className="reset-btn"
                  >
                    전체 초기화
                  </button>
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  gap: "16px",
                  marginBottom: "14px",
                }}
                aria-label="선택된 픽 및 밴 챔피언 현황"
              >
                {draftSideFilter === "all" ? (
                  <>
                    {renderSideStatusBlock("blue")}
                    {renderSideStatusBlock("red")}
                  </>
                ) : (
                  renderSideStatusBlock(draftSideFilter)
                )}
              </div>

              <div
                className={`draft-sides-horizontal ${
                  draftSideFilter !== "all" ? "draft-sides-horizontal--single" : ""
                }`}
              >
                {(draftSideFilter === "all" || draftSideFilter === "blue") && (
                  <div className="draft-side-box draft-side-box--blue">
                    <div className="draft-side-box__title draft-side-box__title--blue">
                      BLUE TEAM (B1 ~ B5)
                    </div>
                    <div className="draft-slots-grid">
                      {BLUE_DRAFT_SLOTS.map(renderSlotSelect)}
                    </div>

                    <div
                      className="draft-side-box__title draft-side-box__title--blue"
                      style={{ marginTop: "14px", fontSize: "12px" }}
                    >
                      BLUE BANS (BB1 ~ BB5)
                    </div>
                    <div className="draft-slots-grid">
                      {BLUE_BAN_SLOTS.map(renderBanSelect)}
                    </div>
                  </div>
                )}

                {(draftSideFilter === "all" || draftSideFilter === "red") && (
                  <div className="draft-side-box draft-side-box--red">
                    <div className="draft-side-box__title draft-side-box__title--red">
                      RED TEAM (R1 ~ R5)
                    </div>
                    <div className="draft-slots-grid">
                      {RED_DRAFT_SLOTS.map(renderSlotSelect)}
                    </div>

                    <div
                      className="draft-side-box__title draft-side-box__title--red"
                      style={{ marginTop: "14px", fontSize: "12px" }}
                    >
                      RED BANS (RB1 ~ RB5)
                    </div>
                    <div className="draft-slots-grid">
                      {RED_BAN_SLOTS.map(renderBanSelect)}
                    </div>
                  </div>
                )}
              </div>
            </section>

            <div className="studio-bottom-grid">
              <section className="studio-panel core-panel">
                <div>
                  <div className="panel-header">
                    <h2 className="panel-heading">02. Pre-Game Draft Win</h2>
                    <span className="studio-subtitle">
                      {!isDraftComplete
                        ? "10인 선택 대기"
                        : draftLoading
                        ? "계산 중..."
                        : "밴픽·스탯 기반"}
                    </span>
                  </div>

                  <div className="win-box">
                    <p className="win-box__side">
                      {effectiveSide === "blue"
                        ? "BLUE DRAFT WIN PROBABILITY"
                        : "RED DRAFT WIN PROBABILITY"}
                    </p>
                    <p className="win-box__rate">
                      {isDraftComplete && draftSimResult
                        ? `${draftSimResult.selectedWinRate}%`
                        : "--.-%"}
                    </p>
                    <p className="win-box__combo">
                      {!isDraftComplete
                        ? "BLUE 5명과 RED 5명 챔피언을 모두 선택하세요"
                        : `BLUE ${draftSimResult?.blueWinRate ?? 50}% / RED ${
                            draftSimResult?.redWinRate ?? 50
                          }%`}
                    </p>
                  </div>

                  <div className="balance-wrap">
                    <div className="balance-labels">
                      <span className="balance-blue">
                        BLUE {isDraftComplete ? (draftSimResult?.blueWinRate ?? 50) : 50}%
                      </span>
                      <span className="balance-red">
                        RED {isDraftComplete ? (draftSimResult?.redWinRate ?? 50) : 50}%
                      </span>
                    </div>
                    <div className="balance-track">
                      <div
                        className="balance-fill--blue"
                        style={{
                          width: `${isDraftComplete ? (draftSimResult?.blueWinRate ?? 50) : 50}%`,
                        }}
                      />
                      <div
                        className="balance-fill--red"
                        style={{
                          width: `${isDraftComplete ? (draftSimResult?.redWinRate ?? 50) : 50}%`,
                        }}
                      />
                    </div>
                  </div>

                  <div className="compare-actions" style={{ marginTop: "16px" }}>
                    <button
                      type="button"
                      onClick={handleContinueToStudioFromDraft}
                      disabled={!isDraftComplete}
                      className="primary-action-btn"
                      style={{
                        width: "100%",
                        opacity: isDraftComplete ? 1 : 0.45,
                        cursor: isDraftComplete ? "pointer" : "not-allowed",
                      }}
                    >
                      {isDraftComplete
                        ? "이 조합으로 인게임 시뮬레이션 이어하기"
                        : "10인 챔피언 선택 후 인게임 이어하기"}
                    </button>
                  </div>
                </div>
              </section>

              <section className="studio-panel combo-panel">
                <div>
                  <h2 className="panel-heading">03. Champion Swap Simulator</h2>
                  <p className="combo-desc">
                    10인 조합을 모두 고른 뒤 교체할 슬롯을 선택하면 승률 상위 후보가 표시됩니다.
                  </p>

                  <label className="field-label" style={{ marginTop: "12px" }}>
                    교체 대상 슬롯
                    <select
                      value={swapSlot}
                      onChange={(e) => setSwapSlot(e.target.value)}
                      className="select-input"
                    >
                      {DRAFT_SLOT_LABELS.map(({ key, label }) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div>
                  <h3 className="rank-list-title">추천 교체 챔피언 순위 (클릭 시 적용)</h3>
                  <div className="rank-list">
                    {!isDraftComplete ? (
                      <div className="rank-item">
                        <span>10개 슬롯의 챔피언을 모두 선택해 주세요.</span>
                      </div>
                    ) : (
                      filteredSwapCandidates.map((cand, idx) => {
                        const matchedChamp =
                          championById.get(Number(cand.champion_id)) ||
                          championByName.get(String(cand.champion_name || "").trim()) ||
                          cand;
                        return (
                          <button
                            key={cand.champion_id}
                            type="button"
                            onClick={() => applyCandidateSwap(cand.champion_id)}
                            className="rank-item"
                            style={{ width: "100%", cursor: "pointer", textAlign: "left" }}
                          >
                            <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
                              <span className="rank-item__index">#{idx + 1}</span>
                              {renderChampionAvatar(matchedChamp, 34)}
                              <span>{cand.champion_name}</span>
                            </div>
                            <div className="rank-item__score">
                              <span>{cand.selectedWinRate}%</span>
                              <span className="rank-item__gain">
                                ({cand.gainPp >= 0 ? `+${cand.gainPp}` : cand.gainPp}%p)
                              </span>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              </section>
            </div>
          </main>
        )}
      </div>
    </div>
  );
}