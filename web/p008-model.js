/**
 * PHSL Project 008: 明末白银危局与通缩螺旋 (1627–1644)
 * Bit-exact JavaScript counterpart of `python/p008_ming_silver_crisis.py`.
 * Includes full Historical <-> MBA Commercial Isomorphism copy dictionary & Cabinet review generator.
 */

(function (global) {
  "use strict";

  const { clamp, Mulberry32 } = global.PHSLCore;

  const REGIONS = [
    {
      id: "beijing",
      name: "京畿·北直隶",
      mbaName: "总部中枢",
      short: "京畿",
      mbaShort: "总部",
      counties: 16,
      baseWealth: 4.2,
      initPeasant: 0.86,
      initRebel: 0.04,
      droughtSensitivity: 0.65,
      neighbors: ["liaodong", "henan", "shaanxi"],
      // Stylized strategic map cell coordinates (col, row) on a 3x2 regional canvas grid
      mapPos: { col: 1, row: 0 },
    },
    {
      id: "liaodong",
      name: "辽东·关宁",
      mbaName: "核心护城河产线",
      short: "辽东",
      mbaShort: "主产线",
      counties: 16,
      baseWealth: 2.0,
      initPeasant: 0.74,
      initRebel: 0.06,
      droughtSensitivity: 0.55,
      neighbors: ["beijing"],
      mapPos: { col: 2, row: 0 },
    },
    {
      id: "shaanxi",
      name: "陕西·关中",
      mbaName: "下沉边缘大区",
      short: "陕西",
      mbaShort: "下沉区",
      counties: 16,
      baseWealth: 2.4,
      initPeasant: 0.72,
      initRebel: 0.10,
      droughtSensitivity: 1.35,
      neighbors: ["beijing", "henan"],
      mapPos: { col: 0, row: 0 },
    },
    {
      id: "henan",
      name: "河南·中原",
      mbaName: "主干腰部市场",
      short: "中原",
      mbaShort: "腰部区",
      counties: 16,
      baseWealth: 4.8,
      initPeasant: 0.82,
      initRebel: 0.06,
      droughtSensitivity: 1.15,
      neighbors: ["shaanxi", "beijing", "jiangnan"],
      mapPos: { col: 0, row: 1 },
    },
    {
      id: "jiangnan",
      name: "江南·苏松",
      mbaName: "高毛利现金牛区",
      short: "江南",
      mbaShort: "现金牛",
      counties: 16,
      baseWealth: 8.6,
      initPeasant: 0.90,
      initRebel: 0.02,
      droughtSensitivity: 0.50,
      neighbors: ["henan", "coastal"],
      mapPos: { col: 1, row: 1 },
    },
    {
      id: "coastal",
      name: "闽粤·海贸",
      mbaName: "出海与外部融资口",
      short: "闽粤",
      mbaShort: "出海口",
      counties: 16,
      baseWealth: 5.0,
      initPeasant: 0.85,
      initRebel: 0.04,
      droughtSensitivity: 0.40,
      neighbors: ["jiangnan"],
      mapPos: { col: 2, row: 1 },
    },
  ];

  const HISTORICAL_EVENTS = {
    1: {
      title: "陕北大旱·王二揭竿",
      desc: "小冰期酷旱袭击关中，陕北赤地千里，边饷催逼之下白水王二率饥民起事。",
      mbaTitle: "下沉市场需求断崖·首家大代理违约",
      mbaDesc: "区域消费骤冷，边缘大区经销商回款逾期，渠道坏账率抬头。",
      droughtDelta: -0.22,
      silverDelta: 0.0,
      qingDelta: 2.0,
      rebelSpark: ["shaanxi", 0.06],
    },
    4: {
      title: "己巳之变·后金绕道京畿",
      desc: "皇太极绕过宁锦防线由喜峰口入关，直逼北京城下，京师震动、军费骤增。",
      mbaTitle: "竞品绕过护城河直攻核心大客户",
      mbaDesc: "头部对手避开你的传统渠道优势，直接以低价切入总部核心客户群。",
      droughtDelta: -0.05,
      silverDelta: -4.0,
      qingDelta: 10.0,
      rebelSpark: ["beijing", 0.03],
    },
    8: {
      title: "大凌河失利·辽饷缺口扩大",
      desc: "辽东战事受挫，关宁兵马折损，朝廷被迫筹措更多军饷填补边防黑洞。",
      mbaTitle: "核心产线失血·刚性运维成本飙升",
      mbaDesc: "前期重资产产线防御战耗资巨大，刚性研发与固定折旧持续吞噬现金流。",
      droughtDelta: -0.06,
      silverDelta: -4.0,
      qingDelta: 7.0,
      rebelSpark: ["shaanxi", 0.05],
    },
    12: {
      title: "料罗湾海战·东南海贸震荡",
      desc: "东南海域荷郑争锋，商船受阻，海外白银汇入出现首轮波动。",
      mbaTitle: "跨境通道波动·外部资本转入观望",
      mbaDesc: "海外业务与跨境融资通道受地缘扰动，美元流动性边际收紧。",
      droughtDelta: 0.0,
      silverDelta: -8.0,
      qingDelta: 3.0,
      rebelSpark: ["coastal", 0.03],
    },
    18: {
      title: "皇太极称帝·清军入关劫掠",
      desc: "后金改国号大清，清军多次入塞劫掠华北财赋与人口，辽东压力陡升。",
      mbaTitle: "头部对手完成巨额融资·全面宣战",
      mbaDesc: "竞争对手拿到新一轮巨额弹药，对腰部与核心市场发起全面价格战。",
      droughtDelta: -0.10,
      silverDelta: -6.0,
      qingDelta: 12.0,
      rebelSpark: ["henan", 0.05],
    },
    23: {
      title: "日本幕府锁国令·东亚白银断流",
      desc: "德川幕府严厉锁国，原占大明海外白银供给半壁江山的日本丁银骤然枯竭，银价飙升。",
      mbaTitle: "全球央行暴力加息·一级市场冻结",
      mbaDesc: "外部廉价资金彻底退潮，行业整体陷入流动性通缩，账面债务实际负担倍增。",
      droughtDelta: -0.08,
      silverDelta: -20.0,
      qingDelta: 5.0,
      rebelSpark: ["henan", 0.04],
    },
    25: {
      title: "马尼拉航线受阻 + 崇祯大旱蝗灾",
      desc: "西班牙美洲白银运量腰斩，同时中原遭遇百年罕见大旱蝗灾，米贵银更贵，民不聊生。",
      mbaTitle: "外资撤离叠加行业需求冰点双重暴击",
      mbaDesc: "供应链断流与终端消费塌方同时发生，高杠杆企业迎来最惨烈的现金流考验。",
      droughtDelta: -0.26,
      silverDelta: -16.0,
      qingDelta: 6.0,
      rebelSpark: ["henan", 0.07],
    },
    28: {
      title: "洛阳陷落·李自成「均田免赋」",
      desc: "闯王攻克洛阳开仓放粮，打出“迎闯王，不纳粮”旗号，中原州县望风瓦解。",
      mbaTitle: "颠覆者「零佣金补贴」虹吸存量渠道",
      mbaDesc: "新兴平台以免费/补贴策略疯狂收割被你压货压垮的腰部代理商。",
      droughtDelta: -0.06,
      silverDelta: -8.0,
      qingDelta: 6.0,
      rebelSpark: ["henan", 0.09],
    },
    31: {
      title: "松锦余波与京师大疫",
      desc: "辽东精锐折损叠加华北鼠疫肆虐，内外危机共振，最后考验降临。",
      mbaTitle: "系统性黑天鹅与组织信心总考验",
      mbaDesc: "外部环境再遭重创叠加核心骨干流失，决定企业能否穿越周期的最后两季。",
      droughtDelta: -0.10,
      silverDelta: -6.0,
      qingDelta: 8.0,
      rebelSpark: ["beijing", 0.07],
    },
  };

  const COPY = {
    history: {
      badge: "PHSL · PROJECT 008 · 历史战略数字风洞",
      title: "明末白银危局与通缩螺旋",
      subtitle: "1627 崇祯登基 — 1644 甲申之变 · 96 县域 ABM × 货币财政流存模型",
      hookTitle: "先看这一句（反直觉核心）",
      hookBody:
        "崇祯覆灭并非「税率太低」，而是海外白银断流 + 恐慌窖藏引发剧烈通缩（银贵谷贱）。在「一条鞭法」折银纳赋体制下，银价暴涨直接倍增了农户的实际粮食税负；朝廷为补辽饷缺口强加「三饷」，反而把自耕农逼成流民、令税基雪崩——形成「越加税，实收白银越少」的死亡螺旋。",
      turnUnit: "崇祯推演",
      kpiTreasury: "太仓存银",
      kpiTreasuryUnit: "万两",
      kpiSilverPrice: "银价通缩倍率",
      kpiSilverPriceSub: "交同额银税需多卖粮",
      kpiPeasant: "自耕农税基",
      kpiRebel: "流民与义军占比",
      kpiLiaodong: "关宁防线稳固度",
      kpiCourt: "朝局稳定性",
      sliderTax: "三饷加派强度",
      sliderTaxHint: "名义税率越高，通缩期实际粮税倍率呈乘数放大",
      sliderMil: "军费拨付比例",
      sliderMilHint: "关宁防线与国内剿匪共用，长期低于 52% 将致防线失守",
      sliderRelief: "灾荒赈济投入",
      sliderReliefHint: "直接对冲陕豫旱灾与银贵压力，遏制自耕农流民化",
      sliderMaritime: "开海通商程度",
      sliderMaritimeHint: "引入海外白银与关税、缓冲锁国冲击，但过高会引发清流弹劾",
      decreesTitle: "中枢关键政令（中途干预）",
      decrees: {
        gentry_tax: {
          name: "官绅一体当差纳粮",
          effect: "农户实负 -26% · 税基 +18% · 朝局 -22",
          desc: "打破江南士绅免税特权，从根本上缓解底层税负，但极易遭东林与文官集团激烈反扑。",
        },
        noble_levy: {
          name: "括饷勋贵 / 助饷捐输",
          effect: "立增太仓白银 · 降窖藏 · 朝局 -16~22",
          desc: "向皇亲国戚与京城勋贵强行募饷救急，可释放民间窖藏白银，最多动用 2 次。",
        },
        paper_silver: {
          name: "本色折征·银钱并行",
          effect: "通缩税负放大 -35%（8回合）· 现银 -8%",
          desc: "允许部分田赋改纳粮食与铜钱，斩断“银贵谷贱”向农户的直接传导链。",
        },
        anticorruption: {
          name: "严整吏治·裁撤冗官",
          effect: "寻租损耗永久 -7.5% · 关中短暂动荡 +3%",
          desc: "压缩户部与地方火耗中饱，提升实收效率；但裁撤驿卒等基层岗位会短期推高流民火花。",
        },
      },
      presets: {
        historical: { label: "崇祯历史路线", tag: "高三饷·严海禁" },
        extreme_tax: { label: "狂加三饷死局", tag: "拉弗死亡螺旋" },
        pacifist: { label: "盲目减税裁军", tag: "关宁失守对照" },
        reform: { label: "开海均税破局", tag: "反事实中兴路径" },
      },
      chainSteps: [
        { key: "silverSupply", label: "海外白银存量" },
        { key: "silverPrice", label: "银价通缩倍率" },
        { key: "realBurden", label: "农户实际税压" },
        { key: "peasant", label: "存活自耕农税基" },
        { key: "revenue", label: "本回合实收白银" },
      ],
      mapTitle: "大明六大战区 · 96 县域 ABM 实时态势",
      mapLegend: ["自耕农稳态", "通缩税压警戒", "流民/义军蔓延"],
      chartFiscalTitle: "太仓存银与本回合财税收支轨迹",
      chartPopTitle: "自耕农税基 vs 流民义军演化",
      mcTitle: "蒙特卡洛压力测试 & 政策相变边界实验室",
      mcSubtitle: "以当前滑块参数（可选叠加关键改革）运行 60 次随机气候与银流扰动，量化 1644 生存概率与“三饷 × 开海”相变悬崖。",
      phaseYLabel: "三饷加派强度 ↑",
      phaseXLabel: "开海通商程度 →",
      outcomes: {
        victory: {
          title: "逆转甲申之变 · 穿越白银通缩周期",
          desc: "你成功在 1644 年春守住京畿与关宁防线，打破「银贵谷贱—加税逼民」的死亡螺旋，为大明赢得了重整河山的窗口。",
        },
        defeat_rebel: {
          title: "流民席卷中原 · 京师煤山倾覆",
          desc: "在白银通缩与苛捐杂税双重绞杀下，自耕农大面积破产化为流民，义军席卷关中中原直逼京城。",
        },
        defeat_liaodong: {
          title: "关宁防线崩溃 · 清军破关南下",
          desc: "边军长期欠饷或军费拨付不足，山海关外铁防土崩瓦解，大明失去北方战略屏障。",
        },
        defeat_bankrupt: {
          title: "太仓彻底枯竭 · 九边哗变解体",
          desc: "连续数季严重赤字且无力补发兵饷，财政信用彻底破产，官军欠饷倒戈引发连锁崩溃。",
        },
        defeat_court: {
          title: "党争剧烈爆发 · 朝局瘫痪失控",
          desc: "激进改革与开放政策在缺乏政治缓冲时同时引爆勋贵与文官集团反扑，中枢政令不出京门。",
        },
      },
      gradeLabels: { S: "中兴明主", A: "力挽狂澜", B: "勉力续命", D: "甲申覆亡" },
    },
    mba: {
      badge: "PHSL · PROJECT 008 · MBA 商业流动性风洞",
      title: "高杠杆集团的流动性挤兑与通缩螺旋",
      subtitle: "17 周期（34 季）现金流保卫战 · 96 区域渠道 ABM × 货币紧缩同构模型",
      hookTitle: "先看这一句（商业反直觉核心）",
      hookBody:
        "外部资本退潮（美元加息/融资冰冬）引发行业通缩时，重资产集团若为维持刚性固定成本，被迫对渠道和优质客户强行提价/压货（加派三饷），反而会击穿经销商现金流、导致优质客群批量违约投奔低价竞品——最终陷入「越压榨存量保利润，现金流死得越快」的挤兑螺旋。",
      turnUnit: "经营周期",
      kpiTreasury: "集团现金储备",
      kpiTreasuryUnit: "百万",
      kpiSilverPrice: "资金紧缩倍率",
      kpiSilverPriceSub: "同等账款需多卖货",
      kpiPeasant: "健康渠道占比",
      kpiRebel: "违约/倒戈渠道",
      kpiLiaodong: "核心壁垒稳固度",
      kpiCourt: "董事会与组织共识",
      sliderTax: "渠道压货/提价力度",
      sliderTaxHint: "通缩期强行提价压货会成倍放大经销商实际资金压力",
      sliderMil: "核心防御/救火预算",
      sliderMilHint: "守护核心产线壁垒与挽回流失渠道，低于 52% 将被竞品击穿",
      sliderRelief: "渠道返利与纾困补贴",
      sliderReliefHint: "在需求冰点定向给核心代理输血，防止连锁违约",
      sliderMaritime: "出海与外部融资开放度",
      sliderMaritimeHint: "拓宽海外现金回流与多元融资渠道，但过快扩张易引发保守股东质疑",
      decreesTitle: "董事会战略破局指令（中途干预）",
      decrees: {
        gentry_tax: {
          name: "打破特权·渠道公平定价",
          effect: "腰部渠道实压 -26% · 营收基数 +18% · 共识 -22",
          desc: "取消头部关联方与老代理隐性返点特权，减轻广大腰部渠道压榨，但会引发既得利益派强烈反弹。",
        },
        noble_levy: {
          name: "大股东增资 / 剥离非核心资产",
          effect: "立增现金储备 · 盘活沉淀资金 · 共识 -16~22",
          desc: "要求大股东紧急注资或变卖闲置资产补充流动性，最多执行 2 次。",
        },
        paper_silver: {
          name: "本币结算·供应链赊销缓冲",
          effect: "资金紧缩传导 -35%（8季）· 即期回款 -8%",
          desc: "引入以货抵账与多币种结算机制，短期切断美元/资金紧缩对基层渠道的致命挤兑。",
        },
        anticorruption: {
          name: "中后台瘦身·严打渠道寻租",
          effect: "运营损耗永久 -7.5% · 边缘大区短期流失 +3%",
          desc: "根治飞单与采购回扣，永久提升净回款率；但裁撤基层地推会引发局部短期动荡。",
        },
      },
      presets: {
        historical: { label: "传统巨头惯性", tag: "压货保报表·慢开放" },
        extreme_tax: { label: "竭泽而渔死局", tag: "极限压榨死亡螺旋" },
        pacifist: { label: "盲目收缩停投", tag: "核心护城河失守" },
        reform: { label: "出海均利破局", tag: "穿越周期范本" },
      },
      chainSteps: [
        { key: "silverSupply", label: "行业外部流动性" },
        { key: "silverPrice", label: "实际债务紧缩倍率" },
        { key: "realBurden", label: "渠道综合资金压力" },
        { key: "peasant", label: "健康活跃渠道基数" },
        { key: "revenue", label: "本季净经营现金流" },
      ],
      mapTitle: "六大业务大区 · 96 区域渠道 ABM 实时态势",
      mapLegend: ["健康回款渠道", "流动性承压预警", "违约/倒戈竞品"],
      chartFiscalTitle: "集团现金储备与每季经营现金流",
      chartPopTitle: "健康渠道基数 vs 违约倒戈率",
      mcTitle: "蒙特卡洛压力测试 & 经营相变边界实验室",
      mcSubtitle: "对当前经营参数运行 60 次随机需求与资本紧缩扰动，绘制穿越周期概率带与「提价压货 × 出海开放」生存相图。",
      phaseYLabel: "渠道提价压货力度 ↑",
      phaseXLabel: "出海与外部融资开放度 →",
      outcomes: {
        victory: {
          title: "成功穿越行业冰冬 · 现金流重回增长",
          desc: "你在连续外部流动性收紧与需求塌方中稳住核心壁垒与健康渠道，避开了「越压榨存量死得越快」的通缩陷阱。",
        },
        defeat_rebel: {
          title: "渠道体系全面崩盘 · 客户大规模倒戈",
          desc: "通缩期持续压货提价击穿了腰部经销商现金流，颠覆性竞品趁虚而入吸干存量市场。",
        },
        defeat_liaodong: {
          title: "核心护城河失守 · 龙头地位易主",
          desc: "因长期削减核心产线与关键研发防御预算，竞品彻底击穿核心业务壁垒。",
        },
        defeat_bankrupt: {
          title: "现金流彻底断裂 · 债务违约重组",
          desc: "连续多季经营性现金流深陷负值，资金链断裂引发供应商与员工连锁挤兑。",
        },
        defeat_court: {
          title: "治理危机爆发 · 董事会失控换帅",
          desc: "多重激进变革同时触怒核心股东与管理层既得利益派，内部政治耗尽执行力。",
        },
      },
      gradeLabels: { S: "穿越周期典范", A: "逆风破局", B: "险渡寒冬", D: "流动性出清" },
    },
  };

  function turnToLabel(turn, perspective = "history") {
    if (perspective === "mba") {
      const yr = 1 + Math.floor(turn / 2);
      const half = turn % 2 === 0 ? "H2" : "H1";
      return turn === 0 ? "第 0 季 (起点)" : `Y${yr} ${half} (T${turn})`;
    }
    const year = 1627 + Math.floor((turn + 1) / 2);
    const season = turn % 2 === 0 ? "秋" : "春";
    return `${year}年${season}`;
  }

  function calcSilverPrice(silverSupply, hoardingRate) {
    const effectiveSilver = Math.max(24.0, silverSupply * (1.0 - hoardingRate));
    return clamp(86.0 / effectiveSilver, 0.65, 3.2);
  }

  class MingSilverSimulator {
    constructor(seed = 1627, policy = null) {
      this.seed = seed;
      this.rng = new Mulberry32(seed);
      this.policy = Object.assign(
        {
          taxRate: 0.55,
          militaryRatio: 0.65,
          reliefBudget: 0.20,
          maritimeOpenness: 0.25,
        },
        policy || {}
      );
      this.state = this._createInitialState();
    }

    _createInitialState() {
      const counties = [];
      for (const reg of REGIONS) {
        for (let idx = 0; idx < reg.counties; idx++) {
          const jitter = (this.rng.nextFloat() - 0.5) * 0.06;
          const peasant = clamp(reg.initPeasant + jitter, 0.5, 0.96);
          const rebel = clamp(reg.initRebel - jitter * 0.4, 0.01, 0.25);
          const ruined = Math.max(0.0, 1.0 - peasant - rebel);
          counties.push({
            regionId: reg.id,
            index: idx,
            baseWealth: reg.baseWealth,
            droughtSensitivity: reg.droughtSensitivity,
            peasant,
            rebel,
            ruined,
            localStress: 0.0,
          });
        }
      }

      const st = {
        turn: 0,
        maxTurns: 34,
        treasury: 340.0,
        silverSupply: 100.0,
        hoardingRate: 0.14,
        silverPriceIndex: 1.0,
        grainIndex: 1.0,
        qingPressure: 28.0,
        liaodongDefense: 78.0,
        courtStability: 70.0,
        corruption: 0.28,
        arrearsStreak: 0,

        gentryTaxReformed: false,
        nobleLevyCount: 0,
        paperSilverTurns: 0,
        anticorruptionCount: 0,

        lastTaxRevenue: 0.0,
        lastCustomsRevenue: 0.0,
        lastMilitaryCost: 0.0,
        lastReliefCost: 0.0,
        lastRealTaxBurden: 1.0,
        cumulativeTaxRevenue: 0.0,
        peakSilverPrice: 1.0,
        peakTaxRevenue: 0.0,
        ended: false,
        outcome: "running",
        outcomeGrade: "",
        counties,
        history: [],
        eventLog: [],
      };
      st.silverPriceIndex = calcSilverPrice(st.silverSupply, st.hoardingRate);
      st.history.push(this._snapshotMetrics(st));
      return st;
    }

    regionAggregates(st = null) {
      const target = st || this.state;
      const agg = {};
      for (const reg of REGIONS) {
        let pSum = 0, rSum = 0, ruSum = 0, sSum = 0, cnt = 0;
        for (const c of target.counties) {
          if (c.regionId === reg.id) {
            pSum += c.peasant;
            rSum += c.rebel;
            ruSum += c.ruined;
            sSum += c.localStress;
            cnt++;
          }
        }
        agg[reg.id] = {
          peasant: pSum / cnt,
          rebel: rSum / cnt,
          ruined: ruSum / cnt,
          stress: sSum / cnt,
        };
      }
      return agg;
    }

    _syncCurrentSnapshot() {
      const st = this.state;
      st.silverPriceIndex = calcSilverPrice(st.silverSupply, st.hoardingRate);
      if (st.silverPriceIndex > st.peakSilverPrice) st.peakSilverPrice = st.silverPriceIndex;
      if (st.history.length > 0) {
        st.history[st.history.length - 1] = this._snapshotMetrics(st);
      }
    }

    applyDecree(decreeId, perspective = "history") {
      const st = this.state;
      if (st.ended) return { ok: false, msg: "推演已结束" };

      const isMba = perspective === "mba";
      if (decreeId === "gentry_tax") {
        if (st.gentryTaxReformed) return { ok: false, msg: "该政令已实施" };
        st.gentryTaxReformed = true;
        st.courtStability = clamp(st.courtStability - 22.0, 0.0, 100.0);
        st.hoardingRate = clamp(st.hoardingRate - 0.04, 0.06, 0.55);
        this._syncCurrentSnapshot();
        const msg = isMba
          ? "已执行「打破特权·渠道公平定价」：腰部渠道实压 -26%，营收基数 +18%，董事会共识 -22。"
          : "已颁布「官绅一体当差纳粮」：农户实负 -26%，税基 +18%，朝局稳定性 -22。";
        st.eventLog.unshift({ turn: st.turn, kind: "decree", title: COPY[perspective].decrees.gentry_tax.name, desc: msg });
        return { ok: true, msg };
      }

      if (decreeId === "noble_levy") {
        if (st.nobleLevyCount >= 2) return { ok: false, msg: "已达执行上限（2次）" };
        st.nobleLevyCount += 1;
        const gain = st.nobleLevyCount === 1 ? 210.0 : 135.0;
        const stabHit = st.nobleLevyCount === 1 ? 16.0 : 22.0;
        st.treasury += gain;
        st.hoardingRate = clamp(st.hoardingRate - 0.06, 0.06, 0.55);
        st.courtStability = clamp(st.courtStability - stabHit, 0.0, 100.0);
        this._syncCurrentSnapshot();
        const msg = isMba
          ? `第 ${st.nobleLevyCount} 次股东注资/资产剥离：现金储备 +${gain} 百万，释放沉淀流动性，治理共识 -${stabHit}。`
          : `第 ${st.nobleLevyCount} 次括饷勋贵：太仓立增 +${gain} 万两，压低窖藏率，朝局稳定性 -${stabHit}。`;
        st.eventLog.unshift({ turn: st.turn, kind: "decree", title: COPY[perspective].decrees.noble_levy.name, desc: msg });
        return { ok: true, msg };
      }

      if (decreeId === "paper_silver") {
        if (st.paperSilverTurns > 0) return { ok: false, msg: `生效中（剩余 ${st.paperSilverTurns} 回合）` };
        st.paperSilverTurns = 8;
        st.courtStability = clamp(st.courtStability - 6.0, 0.0, 100.0);
        this._syncCurrentSnapshot();
        const msg = isMba
          ? "已启用「本币结算·供应链赊销缓冲」（持续 8 季）：资金紧缩向渠道的传导削减 35%。"
          : "已推行「本色折征·银钱并行」（持续 8 回合）：通缩向农户税负的放大效应削减 35%。";
        st.eventLog.unshift({ turn: st.turn, kind: "decree", title: COPY[perspective].decrees.paper_silver.name, desc: msg });
        return { ok: true, msg };
      }

      if (decreeId === "anticorruption") {
        if (st.anticorruptionCount >= 2) return { ok: false, msg: "已达执行上限（2次）" };
        st.anticorruptionCount += 1;
        st.corruption = clamp(st.corruption - 0.075, 0.10, 0.45);
        st.courtStability = clamp(st.courtStability - 10.0, 0.0, 100.0);
        for (const c of st.counties) {
          if (c.regionId === "shaanxi" || c.regionId === "henan") {
            c.rebel = clamp(c.rebel + 0.03, 0.0, 1.0);
            c.peasant = clamp(c.peasant - 0.03, 0.0, 1.0);
          }
        }
        this._syncCurrentSnapshot();
        const msg = isMba
          ? `第 ${st.anticorruptionCount} 次中后台瘦身反腐：运营寻租损耗永久降至 ${(st.corruption * 100).toFixed(1)}%，边缘大区短暂波动。`
          : `第 ${st.anticorruptionCount} 次严整吏治：官僚中饱损耗永久降至 ${(st.corruption * 100).toFixed(1)}%，裁撤驿卒致陕豫短暂起波。`;
        st.eventLog.unshift({ turn: st.turn, kind: "decree", title: COPY[perspective].decrees.anticorruption.name, desc: msg });
        return { ok: true, msg };
      }

      return { ok: false, msg: "未知政令" };
    }

    step(perspective = "history") {
      const st = this.state;
      if (st.ended) return st.history[st.history.length - 1];

      st.turn += 1;
      const p = this.policy;
      const ev = HISTORICAL_EVENTS[st.turn] || null;

      // 1. Exogenous climate, silver flow & Qing pressure
      const weatherNoise = this.rng.normalApprox(0.0, 0.035);
      st.grainIndex = clamp(st.grainIndex + (0.94 - st.grainIndex) * 0.20 + weatherNoise, 0.48, 1.12);

      const secularSilverDrift = st.turn < 12 ? -0.7 : st.turn < 22 ? -2.6 : -3.8;
      const maritimeInflow = p.maritimeOpenness * (st.turn < 22 ? 7.2 : 6.4);
      st.silverSupply = clamp(
        st.silverSupply + secularSilverDrift + maritimeInflow + this.rng.normalApprox(0.0, 1.2),
        28.0,
        130.0
      );

      st.qingPressure = clamp(st.qingPressure + 0.72, 20.0, 88.0);

      if (ev) {
        st.grainIndex = clamp(st.grainIndex + ev.droughtDelta, 0.45, 1.12);
        const silverShock =
          ev.silverDelta < 0 ? ev.silverDelta * (1.0 - 0.38 * p.maritimeOpenness) : ev.silverDelta;
        st.silverSupply = clamp(st.silverSupply + silverShock, 28.0, 130.0);
        st.qingPressure = clamp(st.qingPressure + ev.qingDelta * 0.75, 20.0, 88.0);
        const [sparkReg, sparkAmt] = ev.rebelSpark;
        for (const c of st.counties) {
          if (c.regionId === sparkReg) {
            const delta = sparkAmt * (1.0 - 0.40 * p.reliefBudget);
            c.rebel = clamp(c.rebel + delta, 0.0, 0.98);
            c.peasant = clamp(c.peasant - delta, 0.02, 1.0);
          }
        }
        st.eventLog.unshift({
          turn: st.turn,
          kind: "anchor",
          title: perspective === "mba" ? ev.mbaTitle : ev.title,
          desc: perspective === "mba" ? ev.mbaDesc : ev.desc,
          raw: ev,
        });
      }

      // 2. Endogenous hoarding
      const aggBefore = this.regionAggregates(st);
      const nationalRebelBefore = st.counties.reduce((s, c) => s + c.rebel, 0) / st.counties.length;
      const targetHoarding = clamp(
        0.11 + 0.40 * nationalRebelBefore + (st.treasury < 60 ? 0.08 : 0.0) - 0.07 * p.maritimeOpenness,
        0.07,
        0.50
      );
      st.hoardingRate = clamp(st.hoardingRate + (targetHoarding - st.hoardingRate) * 0.28, 0.07, 0.50);

      // 3. Silver deflation multiplier
      st.silverPriceIndex = calcSilverPrice(st.silverSupply, st.hoardingRate);
      if (st.silverPriceIndex > st.peakSilverPrice) st.peakSilverPrice = st.silverPriceIndex;

      let effectiveSilverMult = st.silverPriceIndex;
      if (st.paperSilverTurns > 0) {
        effectiveSilverMult = 1.0 + (st.silverPriceIndex - 1.0) * 0.65;
        st.paperSilverTurns -= 1;
      }

      // 4. Nominal vs Real tax burden & fiscal cash flow
      const nominalTaxMult = 0.40 + 1.48 * p.taxRate;
      const gentryRelief = st.gentryTaxReformed ? 0.74 : 1.0;
      const gentryBaseBonus = st.gentryTaxReformed ? 1.18 : 1.0;

      let grossTax = 0.0;
      for (const c of st.counties) {
        const localCollect = c.peasant * Math.max(0.18, 1.0 - 1.15 * c.rebel);
        grossTax += c.baseWealth * 0.74 * localCollect * nominalTaxMult * gentryBaseBonus;
      }
      const cashConversion = st.paperSilverTurns > 0 ? 0.92 : 1.0;
      const taxRevenue = grossTax * (1.0 - st.corruption) * cashConversion;

      const coastalHealth = aggBefore.coastal.peasant * 0.6 + aggBefore.jiangnan.peasant * 0.4;
      const customsRevenue =
        p.maritimeOpenness * 78.0 * coastalHealth * (st.silverSupply / 100.0) * (1.0 - st.corruption * 0.45);

      const neededBorderMil = 112.0 + st.qingPressure * 1.60;
      const neededRebelMil = nationalRebelBefore * 360.0;
      const totalNeededMil = neededBorderMil + neededRebelMil;
      const plannedMilSpend = totalNeededMil * p.militaryRatio;
      const reliefSpend = p.reliefBudget * 82.0;
      const adminOverhead = 70.0;

      const netCashFlow = taxRevenue + customsRevenue - plannedMilSpend - reliefSpend - adminOverhead;
      st.treasury += netCashFlow;

      let actualMilRatio = p.militaryRatio;
      if (st.treasury < 0) {
        const shortfallPenalty = clamp(-st.treasury / 145.0, 0.0, 0.58);
        actualMilRatio = Math.max(0.16, p.militaryRatio * (1.0 - shortfallPenalty));
        st.arrearsStreak += 1;
      } else {
        st.arrearsStreak = Math.max(0, st.arrearsStreak - 1);
      }

      st.lastTaxRevenue = taxRevenue;
      st.lastCustomsRevenue = customsRevenue;
      st.lastMilitaryCost = plannedMilSpend;
      st.lastReliefCost = reliefSpend;
      st.cumulativeTaxRevenue += taxRevenue + customsRevenue;
      if (taxRevenue + customsRevenue > st.peakTaxRevenue) {
        st.peakTaxRevenue = taxRevenue + customsRevenue;
      }

      // 5. Update 96 county agents (ABM)
      const neighborMap = {};
      for (const r of REGIONS) neighborMap[r.id] = r.neighbors;
      const suppressionPower = clamp((actualMilRatio - 0.34) * 0.19, -0.05, 0.14);
      let totalBurdenAccum = 0.0;

      for (const c of st.counties) {
        const localHarvest = clamp(1.0 - (1.0 - st.grainIndex) * c.droughtSensitivity, 0.34, 1.15);
        const realBurden = (nominalTaxMult * effectiveSilverMult * gentryRelief) / localHarvest;
        const reliefShield = p.reliefBudget * (localHarvest < 0.85 ? 0.48 : 0.22);
        const netStress = realBurden - reliefShield;
        c.localStress = netStress;
        totalBurdenAccum += netStress;

        const nbrIds = neighborMap[c.regionId];
        let nbrRebel = 0.0;
        for (const nid of nbrIds) nbrRebel += aggBefore[nid].rebel;
        nbrRebel /= nbrIds.length;
        const ownRegRebel = aggBefore[c.regionId].rebel;

        const bankruptRate = netStress > 1.20 ? 0.029 * Math.pow(netStress - 1.20, 1.46) : 0.0;
        const mutinyPush = st.treasury < -55 ? 0.026 : 0.0;
        const contagionPush = 0.028 * ownRegRebel + 0.020 * nbrRebel;
        const rebelInflow =
          c.peasant *
          clamp(bankruptRate + contagionPush * (0.38 + Math.max(0.0, netStress - 0.95)) + mutinyPush, 0.0, 0.28);

        const pacify =
          c.rebel * clamp(suppressionPower + (netStress < 1.20 ? 0.045 * p.reliefBudget : 0.0), 0.0, 0.22);
        const reclaim = c.ruined * (netStress < 1.10 && c.rebel < 0.14 ? 0.05 : 0.01);
        const microNoise = this.rng.normalApprox(0.0, 0.006);

        const newRebel = clamp(c.rebel + rebelInflow - pacify + microNoise, 0.005, 0.96);
        const newRuined = clamp(c.ruined + rebelInflow * 0.26 - reclaim, 0.0, 0.55);
        const newPeasant = clamp(1.0 - newRebel - newRuined, 0.02, 0.99);
        const norm = newPeasant + newRebel + newRuined;
        c.peasant = newPeasant / norm;
        c.rebel = newRebel / norm;
        c.ruined = newRuined / norm;
      }

      st.lastRealTaxBurden = totalBurdenAccum / st.counties.length;

      // 6. Liaodong border defense & Court stability
      let borderBalance = (actualMilRatio - 0.52) * 19.0 - Math.max(0.0, st.qingPressure - 34.0) * 0.068;
      if (st.treasury < -40) borderBalance -= 5.0;
      st.liaodongDefense = clamp(st.liaodongDefense + borderBalance, 0.0, 100.0);

      const aggAfter = this.regionAggregates(st);
      const nationalRebelAfter = st.counties.reduce((s, c) => s + c.rebel, 0) / st.counties.length;
      let courtDelta = 1.6;
      if (p.maritimeOpenness > 0.62) courtDelta -= (p.maritimeOpenness - 0.62) * 5.2;
      if (nationalRebelAfter > 0.24) courtDelta -= (nationalRebelAfter - 0.24) * 14.0;
      if (st.treasury > 180 && st.liaodongDefense > 55) courtDelta += 1.3;
      if (st.treasury < -30) courtDelta -= 3.5;
      st.courtStability = clamp(st.courtStability + courtDelta, 0.0, 100.0);

      // 7. Terminal conditions
      const beijingRebel = aggAfter.beijing.rebel;
      if (beijingRebel >= 0.60 || nationalRebelAfter >= 0.46) {
        st.ended = true;
        st.outcome = "defeat_rebel";
        st.outcomeGrade = "D";
      } else if (st.liaodongDefense <= 10.0) {
        st.ended = true;
        st.outcome = "defeat_liaodong";
        st.outcomeGrade = "D";
      } else if (st.treasury <= -120.0 && st.arrearsStreak >= 3) {
        st.ended = true;
        st.outcome = "defeat_bankrupt";
        st.outcomeGrade = "D";
      } else if (st.courtStability <= 8.0) {
        st.ended = true;
        st.outcome = "defeat_court";
        st.outcomeGrade = "D";
      } else if (st.turn >= st.maxTurns) {
        st.ended = true;
        st.outcome = "victory";
        const avgPeasant = st.counties.reduce((s, c) => s + c.peasant, 0) / st.counties.length;
        const score =
          avgPeasant * 45.0 +
          (st.liaodongDefense / 100.0) * 25.0 +
          clamp(st.treasury / 350.0, 0.0, 1.0) * 15.0 +
          (st.courtStability / 100.0) * 15.0;
        st.outcomeGrade = score >= 74 ? "S" : score >= 60 ? "A" : "B";
      }

      const snap = this._snapshotMetrics(st);
      st.history.push(snap);
      return snap;
    }

    _snapshotMetrics(st) {
      const agg = this.regionAggregates(st);
      const n = st.counties.length;
      const peasantShare = st.counties.reduce((s, c) => s + c.peasant, 0) / n;
      const rebelShare = st.counties.reduce((s, c) => s + c.rebel, 0) / n;
      return {
        turn: st.turn,
        treasury: Number(st.treasury.toFixed(1)),
        silverSupply: Number(st.silverSupply.toFixed(1)),
        hoardingRate: Number(st.hoardingRate.toFixed(3)),
        silverPriceIndex: Number(st.silverPriceIndex.toFixed(2)),
        grainIndex: Number(st.grainIndex.toFixed(2)),
        peasantShare: Number(peasantShare.toFixed(3)),
        rebelShare: Number(rebelShare.toFixed(3)),
        liaodongDefense: Number(st.liaodongDefense.toFixed(1)),
        courtStability: Number(st.courtStability.toFixed(1)),
        taxRevenue: Number(st.lastTaxRevenue.toFixed(1)),
        customsRevenue: Number(st.lastCustomsRevenue.toFixed(1)),
        militaryCost: Number(st.lastMilitaryCost.toFixed(1)),
        reliefCost: Number(st.lastReliefCost.toFixed(1)),
        realTaxBurden: Number(st.lastRealTaxBurden.toFixed(2)),
        outcome: st.outcome,
        regions: agg,
      };
    }
  }

  /**
   * Generate Cabinet / Privy Council ("张阁老 / 大学士") style post-mortem review.
   * Connects the free historical simulator naturally to PHSL's commercial "枢密院" brand.
   */
  function generateAdvisorReview(sim, perspective = "history") {
    const st = sim.state;
    const p = sim.policy;
    const last = st.history[st.history.length - 1];
    const isMba = perspective === "mba";

    if (st.outcome === "victory") {
      if (isMba) {
        return {
          zhangTitle: "首席财务官（张阁老·风控视角）",
          zhangText: `穿越 34 季冰冬且保住 ${(last.peasantShare * 100).toFixed(1)}% 健康渠道，核心在于没有在资金紧缩期（峰值 ${st.peakSilverPrice.toFixed(2)}×）强行压货。累计净回款 ${st.cumulativeTaxRevenue.toFixed(0)} 百万，证明「保护税基/渠道池」比短期竭泽而渔多赚一倍现金流。`,
          scholarTitle: "战略合伙人（大学士·周期视角）",
          scholarText: `${st.gentryTaxReformed ? "你敢于推行公平定价打破特权，" : "若能更早打破特权结构，"}配合出海融资（${Math.round(p.maritimeOpenness * 100)}%）对冲外部流动性断崖，这是典型的「逆周期资产负债表重构」教科书案例。`,
        };
      }
      return {
        zhangTitle: "枢密院首辅·张阁老（财政算账）",
        zhangText: `陛下撑过崇祯十七年，太仓尚余 ${st.treasury.toFixed(0)} 万两、自耕农保有 ${(last.peasantShare * 100).toFixed(1)}%。老臣算过一笔账：银价最紧时飙至 ${st.peakSilverPrice.toFixed(2)} 倍，全靠未盲目加派三饷、以海贸关税补血，累计实收 ${st.cumulativeTaxRevenue.toFixed(0)} 万两，反比历史严征高出一大截！`,
        scholarTitle: "文渊阁大学士（史观复盘）",
        scholarText: `${st.gentryTaxReformed ? "推行「官绅一体纳粮」虽险些引发党争，却真正保住了江南与中原税基；" : "此次未动士绅根基已属险胜，若遇更烈旱灾仍须均摊赋役；"}以史为鉴，明亡非亡于缺兵，实亡于通缩之下的财政制度僵化。`,
      };
    }

    if (st.outcome === "defeat_rebel") {
      if (isMba) {
        return {
          zhangTitle: "首席财务官（张阁老·风控视角）",
          zhangText: `止步于第 ${st.turn} 季。资金紧缩倍率升至 ${st.peakSilverPrice.toFixed(2)}× 时，渠道压货力度仍维持在 ${Math.round(p.taxRate * 100)}%，导致腰部经销商综合资金压力突破 1.20 警戒线，违约倒戈形成链式踩踏，实收现金反而越榨越少。`,
          scholarTitle: "战略合伙人（大学士·周期视角）",
          scholarText: `破局建议：外部流动性收紧前就该把出海开放度提到 60%+，同时在需求冰点启用「本币结算缓冲」与「渠道返利纾困」，绝不可用加价压货去填固定成本窟窿。`,
        };
      }
      return {
        zhangTitle: "枢密院首辅·张阁老（财政算账）",
        zhangText: `止步于 ${turnToLabel(st.turn, "history")}。银价飙升至 ${st.peakSilverPrice.toFixed(2)} 倍时，三饷仍压在 ${Math.round(p.taxRate * 100)}% 高位，农户实负突破临界点——越加税，自耕农越逃亡，最终实收骤降、剿匪军费反噬太仓，重演了崇祯年间的死亡螺旋。`,
        scholarTitle: "文渊阁大学士（史观复盘）",
        scholarText: `破局之钥在三条：其一，趁 1639 日本锁国前及早开海（60%+）稳住白银供给；其二，关中中原大旱时果断降三饷、提赈济；其三，借「官绅一体纳粮」与「本色折征」切断银贵谷贱的传导链。`,
      };
    }

    if (st.outcome === "defeat_liaodong") {
      return isMba
        ? {
            zhangTitle: "首席财务官（张阁老·风控视角）",
            zhangText: `第 ${st.turn} 季核心护城河产线被击穿。防御预算（${Math.round(p.militaryRatio * 100)}%）或现金缺口导致核心壁垒持续失血，竞争对手趁虚而入。`,
            scholarTitle: "战略合伙人（大学士·周期视角）",
            scholarText: `降本不是砍核心护城河：必须把防御预算守在 62%–72% 区间，通过开海增收和反腐降耗来供血，而非靠自废武功省钱。`,
          }
        : {
            zhangTitle: "枢密院首辅·张阁老（财政算账）",
            zhangText: `${turnToLabel(st.turn, "history")} 关宁防线告破。军费拨付（${Math.round(p.militaryRatio * 100)}%）不足或太仓欠饷拖垮了边军战力，致使清军长驱直入。`,
            scholarTitle: "文渊阁大学士（史观复盘）",
            scholarText: `减税固然安民，但辽东乃国门锁钥。军费拨付需维持在 62%–72% 左右，同时以「开海关税 + 严整吏治」开源节流，方能外御强敌、内安黎民。`,
          };
    }

    if (st.outcome === "defeat_bankrupt") {
      return isMba
        ? {
            zhangTitle: "首席财务官（张阁老·风控视角）",
            zhangText: `第 ${st.turn} 季现金流彻底断裂（结余 ${st.treasury.toFixed(0)} 百万）。税基/定价过低叠加持续刚性支出，使集团连续多季深陷负现金流。`,
            scholarTitle: "战略合伙人（大学士·周期视角）",
            scholarText: `低价让利必须有增量现金流对冲：趁早打开出海口（关税/海外回款）、清理中后台寻租，危机时果断动用「股东增资」跨过流动性冰点。`,
          }
        : {
            zhangTitle: "枢密院首辅·张阁老（财政算账）",
            zhangText: `${turnToLabel(st.turn, "history")} 太仓彻底枯竭（赤字 ${st.treasury.toFixed(0)} 万两），连续三季欠饷引发九边哗变。一味轻徭薄赋却不开海源、不整吏治，同样无法支撑两线战事。`,
            scholarTitle: "文渊阁大学士（史观复盘）",
            scholarText: `财政如治水：单靠节流不够，须以 30%–40% 适度税率配合 65%+ 开海关税，并在 1639–1641 银荒谷底果断「括饷勋贵」渡过赤字峭壁。`,
          };
    }

    return isMba
      ? {
          zhangTitle: "首席财务官（张阁老·风控视角）",
          zhangText: `第 ${st.turn} 季董事会共识崩裂（降至 ${st.courtStability.toFixed(0)}）。短时间内连续推出多项触及既得利益的激进改革，超出了组织政治承受阈值。`,
          scholarTitle: "战略合伙人（大学士·周期视角）",
          scholarText: `改革要讲究节奏：等现金流与核心业务企稳、共识回升后再逐项推进，不要在同一时期叠加过多激进动作。`,
        }
      : {
          zhangTitle: "枢密院首辅·张阁老（财政算账）",
          zhangText: `${turnToLabel(st.turn, "history")} 朝局崩解（稳定度跌至 ${st.courtStability.toFixed(0)}）。短时间内连动勋贵、士绅与海禁，群臣离心，政令已难出京城。`,
          scholarTitle: "文渊阁大学士（史观复盘）",
          scholarText: `变法首重次序：先严整吏治、缓步开海养出朝堂威望，待政局稳固再行「官绅一体纳粮」，切忌四面树敌。`,
        };
  }

  /**
   * Compute 7x7 survival phase diagram over (taxRate x maritimeOpenness).
   */
  function computePhaseDiagram({ militaryRatio = 0.66, reliefBudget = 0.30, withReforms = false, runsPerCell = 8 } = {}) {
    const steps = 7;
    const grid = [];
    for (let ti = 0; ti < steps; ti++) {
      const taxRate = ti / (steps - 1);
      const row = [];
      for (let mi = 0; mi < steps; mi++) {
        const maritimeOpenness = mi / (steps - 1);
        let wins = 0;
        let failReason = {};
        for (let r = 0; r < runsPerCell; r++) {
          const sim = new MingSilverSimulator(2000 + ti * 100 + mi * 10 + r, {
            taxRate,
            militaryRatio,
            reliefBudget,
            maritimeOpenness,
          });
          while (!sim.state.ended) {
            if (withReforms) {
              if (sim.state.turn === 2) sim.applyDecree("anticorruption");
              if (sim.state.turn === 6) sim.applyDecree("gentry_tax");
              if (sim.state.turn === 22) sim.applyDecree("paper_silver");
            }
            sim.step();
          }
          if (sim.state.outcome === "victory") wins++;
          else failReason[sim.state.outcome] = (failReason[sim.state.outcome] || 0) + 1;
        }
        let dominantFail = "";
        let maxCnt = 0;
        for (const [k, v] of Object.entries(failReason)) {
          if (v > maxCnt) {
            maxCnt = v;
            dominantFail = k;
          }
        }
        row.push({
          taxRate: Number(taxRate.toFixed(2)),
          maritimeOpenness: Number(maritimeOpenness.toFixed(2)),
          winRate: Number((wins / runsPerCell).toFixed(2)),
          dominantFail,
        });
      }
      grid.push(row);
    }
    return grid;
  }

  function applyPresetHook(presetName, sim, perspective = "history") {
    const t = sim.state.turn;
    if (presetName === "historical") {
      if (t === 10) sim.policy.taxRate = 0.72;
      if (t === 20) sim.policy.taxRate = 0.88;
    } else if (presetName === "reform") {
      if (t === 2 && sim.state.anticorruptionCount === 0) sim.applyDecree("anticorruption", perspective);
      if (t === 6 && !sim.state.gentryTaxReformed) sim.applyDecree("gentry_tax", perspective);
      if (t === 14 && sim.state.anticorruptionCount === 1) sim.applyDecree("anticorruption", perspective);
      if (t === 22 && sim.state.paperSilverTurns === 0) sim.applyDecree("paper_silver", perspective);
      if (t === 25 && sim.state.treasury < 180 && sim.state.nobleLevyCount === 0) {
        sim.applyDecree("noble_levy", perspective);
      }
      if (t === 30 && sim.state.paperSilverTurns === 0) sim.applyDecree("paper_silver", perspective);
      sim.policy.reliefBudget = t >= 23 && t <= 28 ? 0.52 : 0.34;
    }
  }

  const PRESET_POLICIES = {
    historical: { taxRate: 0.58, militaryRatio: 0.68, reliefBudget: 0.14, maritimeOpenness: 0.20 },
    extreme_tax: { taxRate: 0.95, militaryRatio: 0.72, reliefBudget: 0.05, maritimeOpenness: 0.10 },
    pacifist: { taxRate: 0.12, militaryRatio: 0.30, reliefBudget: 0.45, maritimeOpenness: 0.35 },
    reform: { taxRate: 0.32, militaryRatio: 0.70, reliefBudget: 0.38, maritimeOpenness: 0.78 },
  };

  global.PHSLP008 = {
    REGIONS,
    HISTORICAL_EVENTS,
    COPY,
    PRESET_POLICIES,
    turnToLabel,
    calcSilverPrice,
    MingSilverSimulator,
    generateAdvisorReview,
    computePhaseDiagram,
    applyPresetHook,
  };
})(typeof window !== "undefined" ? window : globalThis);
