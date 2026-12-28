/**
 * 纯浏览器/Node 标准 Intl API 时区与夏令时动态计算模块
 * 不写死任何时差、切换日期或年份规则，完全基于 IANA 时区数据推算。
 */

export const BEIJING_TIMEZONE = 'Asia/Shanghai';

const WEEKDAY_MAP = {
  Mon: { index: 1, zh: '周一', isWeekday: true },
  Tue: { index: 2, zh: '周二', isWeekday: true },
  Wed: { index: 3, zh: '周三', isWeekday: true },
  Thu: { index: 4, zh: '周四', isWeekday: true },
  Fri: { index: 5, zh: '周五', isWeekday: true },
  Sat: { index: 6, zh: '周六', isWeekday: false },
  Sun: { index: 7, zh: '周日', isWeekday: false },
};

const partsFormatterCache = new Map();
const yearBoundsCache = new Map();
const nextTransitionCache = new Map();

function pad2(n) {
  return String(n).padStart(2, '0');
}

function getPartsFormatter(timeZone) {
  let formatter = partsFormatterCache.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      weekday: 'short',
      hourCycle: 'h23',
    });
    partsFormatterCache.set(timeZone, formatter);
  }
  return formatter;
}

/**
 * 获取指定 UTC 时间戳在某 IANA 时区下的本地拆解时间
 */
export function getLocalParts(timeZone, utcMs) {
  const parts = getPartsFormatter(timeZone).formatToParts(new Date(utcMs));
  const map = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = part.value;
    }
  }
  const year = Number(map.year);
  const month = Number(map.month);
  const day = Number(map.day);
  let hour = Number(map.hour);
  if (hour === 24) hour = 0;
  const minute = Number(map.minute);
  const second = Number(map.second);
  const weekdayInfo = WEEKDAY_MAP[map.weekday] || { index: 1, zh: '', isWeekday: true };

  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    weekdayIndex: weekdayInfo.index,
    weekdayZh: weekdayInfo.zh,
    isWeekday: weekdayInfo.isWeekday,
    dateStr: `${year}-${pad2(month)}-${pad2(day)}`,
    shortDateStr: `${month}月${day}日`,
    timeStr: `${pad2(hour)}:${pad2(minute)}:${pad2(second)}`,
    hmStr: `${pad2(hour)}:${pad2(minute)}`,
  };
}

/**
 * 计算指定 UTC 时间戳在某时区的 UTC 偏移量（单位：分钟，东区为正，西区为负）
 */
export function getOffsetMinutes(timeZone, utcMs) {
  const p = getLocalParts(timeZone, utcMs);
  const localAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  const flooredUtc = Math.floor(utcMs / 1000) * 1000;
  return Math.round((localAsUtc - flooredUtc) / 60000);
}

/**
 * 将一个已应用偏移后的毫秒数格式化为年月日时分（按 UTC 分量读取）
 */
function formatShiftedMs(shiftedMs) {
  const d = new Date(shiftedMs);
  const year = d.getUTCFullYear();
  const month = d.getUTCMonth() + 1;
  const day = d.getUTCDate();
  const hour = d.getUTCHours();
  const minute = d.getUTCMinutes();
  return {
    year,
    month,
    day,
    hour,
    minute,
    dateStr: `${year}-${pad2(month)}-${pad2(day)}`,
    hmStr: `${pad2(hour)}:${pad2(minute)}`,
    dateTimeStr: `${year}-${pad2(month)}-${pad2(day)} ${pad2(hour)}:${pad2(minute)}`,
  };
}

/**
 * 探测某时区在指定年份前后是否存在夏令时切换，并返回最小（标准/冬令时）与最大（夏令时）偏移量
 */
function getYearOffsetBounds(timeZone, year) {
  const cacheKey = `${timeZone}|${year}`;
  const cached = yearBoundsCache.get(cacheKey);
  if (cached) return cached;

  let minOffset = Infinity;
  let maxOffset = -Infinity;

  // 采样覆盖当年及相邻年份的每月 1 日与 15 日，兼容南北半球夏令时周期
  for (let y = year; y <= year + 1; y++) {
    for (let m = 0; m < 12; m++) {
      const off1 = getOffsetMinutes(timeZone, Date.UTC(y, m, 1, 12, 0, 0));
      if (off1 < minOffset) minOffset = off1;
      if (off1 > maxOffset) maxOffset = off1;

      const off15 = getOffsetMinutes(timeZone, Date.UTC(y, m, 15, 12, 0, 0));
      if (off15 < minOffset) minOffset = off15;
      if (off15 > maxOffset) maxOffset = off15;
    }
  }

  const result = {
    minOffset,
    maxOffset,
    observesDst: minOffset !== maxOffset,
  };
  yearBoundsCache.set(cacheKey, result);
  return result;
}

/**
 * 判断指定时刻在某时区属于：夏令时 / 冬令时 / 全年不变
 */
export function getDstStatus(timeZone, utcMs) {
  const local = getLocalParts(timeZone, utcMs);
  const offset = getOffsetMinutes(timeZone, utcMs);
  const bounds = getYearOffsetBounds(timeZone, local.year);

  if (!bounds.observesDst) {
    return {
      code: 'fixed',
      label: '全年不变',
      observesDst: false,
    };
  }

  if (offset > bounds.minOffset) {
    return {
      code: 'dst',
      label: '夏令时',
      observesDst: true,
    };
  }

  return {
    code: 'standard',
    label: '冬令时',
    observesDst: true,
  };
}

/**
 * 格式化数字（保留必要小数，如 2.5，整数去掉小数点）
 */
function formatHoursNumber(minutes) {
  const absHours = Math.abs(minutes) / 60;
  if (Number.isInteger(absHours)) {
    return String(absHours);
  }
  return Number(absHours.toFixed(2)).toString();
}

/**
 * 格式化 UTC 偏移量，例如 UTC+8、UTC-8、UTC+5:30
 */
export function formatUtcOffset(offsetMinutes) {
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMinutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  if (m === 0) {
    return `UTC${sign}${h}`;
  }
  return `UTC${sign}${h}:${pad2(m)}`;
}

/**
 * 格式化与北京的时差
 */
export function formatDiffFromBeijing(diffMinutes, isReference = false) {
  if (isReference) {
    return {
      short: '基准时区',
      long: '基准时区（北京时间）',
      numeric: '±0h',
    };
  }
  if (diffMinutes === 0) {
    return {
      short: '与北京同步',
      long: '与北京无时差',
      numeric: '±0h',
    };
  }
  const hoursStr = formatHoursNumber(diffMinutes);
  if (diffMinutes > 0) {
    return {
      short: `快 ${hoursStr} 小时`,
      long: `比北京快 ${hoursStr} 小时`,
      numeric: `+${hoursStr}h`,
    };
  }
  return {
    short: `慢 ${hoursStr} 小时`,
    long: `比北京慢 ${hoursStr} 小时`,
    numeric: `-${hoursStr}h`,
  };
}

/**
 * 计算当地时间与北京日期的日差（-1 前一天，0 同一天，+1 后一天）
 */
export function getDayDiffFromBeijing(localParts, beijingParts) {
  const localDayUtc = Date.UTC(localParts.year, localParts.month - 1, localParts.day);
  const bjDayUtc = Date.UTC(beijingParts.year, beijingParts.month - 1, beijingParts.day);
  const diffDays = Math.round((localDayUtc - bjDayUtc) / 86400000);

  let label = '';
  if (diffDays === -1) label = '前一天';
  else if (diffDays === 1) label = '后一天';
  else if (diffDays < -1) label = `早 ${Math.abs(diffDays)} 天`;
  else if (diffDays > 1) label = `晚 ${diffDays} 天`;

  return { diffDays, label };
}

/**
 * 判断是否处于当地工作时间（工作日 09:00–18:00）
 */
export function getWorkStatus(localParts) {
  if (!localParts.isWeekday) {
    return {
      isWorking: false,
      code: 'weekend',
      label: '周末休息',
      shortLabel: '周末休息',
    };
  }
  if (localParts.hour >= 9 && localParts.hour < 18) {
    return {
      isWorking: true,
      code: 'working',
      label: '工作时间',
      shortLabel: '工作时间',
    };
  }
  return {
    isWorking: false,
    code: 'off-hours',
    label: '非工作时间',
    shortLabel: '非工作时间',
  };
}

/**
 * 从 IANA 时区数据动态推算下一次夏令时切换
 * 返回值中 localBefore 为切换触发时的当地时钟读数（例如 02:00 拨快至 03:00，或 03:00 拨慢至 02:00）
 */
export function findNextTransition(timeZone, fromMs, referenceTimeZone = BEIJING_TIMEZONE) {
  const cached = nextTransitionCache.get(timeZone);
  if (cached && fromMs >= cached.validFromMs && fromMs < cached.validUntilMs) {
    return cached.value;
  }

  const startMs = Math.floor(fromMs / 1000) * 1000;
  const startOffset = getOffsetMinutes(timeZone, startMs);

  const STEP_MS = 3 * 24 * 60 * 60 * 1000; // 每 3 天步进，最多约 134 次探测
  const MAX_MS = startMs + 400 * 24 * 60 * 60 * 1000;

  let prevT = startMs;
  let prevOffset = startOffset;
  let foundLow = null;
  let foundHigh = null;

  for (let t = startMs + STEP_MS; t <= MAX_MS; t += STEP_MS) {
    const off = getOffsetMinutes(timeZone, t);
    if (off !== prevOffset) {
      foundLow = prevT;
      foundHigh = t;
      break;
    }
    prevT = t;
    prevOffset = off;
  }

  if (foundLow === null) {
    const result = null;
    nextTransitionCache.set(timeZone, {
      validFromMs: startMs,
      validUntilMs: startMs + 24 * 60 * 60 * 1000,
      value: result,
    });
    return result;
  }

  // 二分查找精确到秒级的切换点（high 为新偏移量生效的第一秒）
  let low = foundLow;
  let high = foundHigh;
  while (high - low > 1000) {
    const mid = Math.floor((low + high) / 2000) * 1000;
    if (mid <= low) break;
    const midOffset = getOffsetMinutes(timeZone, mid);
    if (midOffset === prevOffset) {
      low = mid;
    } else {
      high = mid;
    }
  }

  const preOffset = getOffsetMinutes(timeZone, high - 1000);
  const postOffset = getOffsetMinutes(timeZone, high);
  const deltaMinutes = postOffset - preOffset;
  const direction = deltaMinutes > 0 ? 'forward' : 'backward';
  const directionZh = deltaMinutes > 0 ? '拨快' : '拨慢';
  const shiftHoursStr = formatHoursNumber(deltaMinutes);

  const localBefore = formatShiftedMs(high + preOffset * 60000);
  const localAfter = formatShiftedMs(high + postOffset * 60000);

  const refOffsetAfter = getOffsetMinutes(referenceTimeZone, high);
  const newDiffMinutes = postOffset - refOffsetAfter;
  const newDiffFormatted = formatDiffFromBeijing(newDiffMinutes, timeZone === referenceTimeZone);

  const result = {
    transitionMs: high,
    preOffsetMinutes: preOffset,
    postOffsetMinutes: postOffset,
    deltaMinutes,
    direction,
    directionZh,
    shiftHoursStr,
    shiftLabel: `${directionZh} ${shiftHoursStr} 小时`,
    localDate: localBefore.dateStr,
    localTime: localBefore.hmStr,
    localDateTime: localBefore.dateTimeStr,
    afterLocalTime: localAfter.hmStr,
    afterLocalDateTime: localAfter.dateTimeStr,
    newDiffMinutes,
    newDiffLabel: newDiffFormatted.short,
    newDiffNumeric: newDiffFormatted.numeric,
    newUtcOffset: formatUtcOffset(postOffset),
  };

  nextTransitionCache.set(timeZone, {
    validFromMs: startMs,
    validUntilMs: high,
    value: result,
  });

  return result;
}

/**
 * 将某个时区的本地墙钟时间（年/月/日 时:分）解析为精确的 UTC 时间戳。
 * 自动处理三种情况：
 * - unique: 正常唯一时间
 * - ambiguous: 夏令时结束导致同一当地时间出现两次（返回两个候选时刻供用户选择）
 * - nonexistent: 夏令时开始导致该当地时间被跳过（返回切换详情和建议有效时间）
 */
export function resolveLocalDateTime(timeZone, year, month, day, hour, minute, second = 0) {
  const naiveUtcMs = Date.UTC(year, month - 1, day, hour, minute, second);

  // 在目标时刻前后 ±24 小时内采样所有可能出现的偏移量
  const probeHours = [-24, -14, -8, -4, -2, -1, 0, 1, 2, 4, 8, 14, 24];
  const candidateOffsets = new Set();
  for (const h of probeHours) {
    candidateOffsets.add(getOffsetMinutes(timeZone, naiveUtcMs + h * 3600000));
  }

  const matchedMap = new Map();
  for (const offMin of candidateOffsets) {
    const candidateMs = naiveUtcMs - offMin * 60000;
    const actual = getLocalParts(timeZone, candidateMs);
    if (
      actual.year === year &&
      actual.month === month &&
      actual.day === day &&
      actual.hour === hour &&
      actual.minute === minute &&
      actual.second === second
    ) {
      const actualOff = getOffsetMinutes(timeZone, candidateMs);
      matchedMap.set(candidateMs, {
        utcMs: candidateMs,
        offsetMinutes: actualOff,
        utcOffsetLabel: formatUtcOffset(actualOff),
        dst: getDstStatus(timeZone, candidateMs),
      });
    }
  }

  const matches = Array.from(matchedMap.values()).sort((a, b) => a.utcMs - b.utcMs);

  if (matches.length === 1) {
    return {
      status: 'unique',
      matches,
    };
  }

  if (matches.length >= 2) {
    const enriched = matches.map((item, idx) => ({
      ...item,
      index: idx,
      occurrenceLabel:
        idx === 0
          ? `第一次（${item.dst.label} · ${item.utcOffsetLabel}，拨慢前）`
          : `第二次（${item.dst.label} · ${item.utcOffsetLabel}，拨慢后）`,
    }));
    return {
      status: 'ambiguous',
      matches: enriched,
    };
  }

  // matches.length === 0：夏令时开始跳过的无效时间
  const transition = findNextTransition(timeZone, naiveUtcMs - 24 * 60 * 60 * 1000);
  const preSuggestion = transition
    ? getLocalParts(timeZone, transition.transitionMs - 60000)
    : null;
  const postSuggestion = transition
    ? getLocalParts(timeZone, transition.transitionMs)
    : null;

  return {
    status: 'nonexistent',
    matches: [],
    transition,
    suggestions: transition
      ? [
          {
            label: `改为 ${preSuggestion.hmStr}（拨快前）`,
            dateStr: preSuggestion.dateStr,
            hmStr: preSuggestion.hmStr,
          },
          {
            label: `改为 ${postSuggestion.hmStr}（拨快后）`,
            dateStr: postSuggestion.dateStr,
            hmStr: postSuggestion.hmStr,
          },
        ]
      : [],
  };
}

/**
 * 计算某个时刻下单个地点的完整展示数据
 */
export function computeLocationSnapshot(location, utcMs, referenceTimeZone = BEIJING_TIMEZONE) {
  const local = getLocalParts(location.timeZone, utcMs);
  const refLocal = getLocalParts(referenceTimeZone, utcMs);

  const offsetMinutes = getOffsetMinutes(location.timeZone, utcMs);
  const refOffsetMinutes = getOffsetMinutes(referenceTimeZone, utcMs);
  const diffMinutes = offsetMinutes - refOffsetMinutes;

  const isReference = Boolean(location.isReference);
  const diffInfo = formatDiffFromBeijing(diffMinutes, isReference);
  const dayDiff = isReference
    ? { diffDays: 0, label: '' }
    : getDayDiffFromBeijing(local, refLocal);
  const dst = getDstStatus(location.timeZone, utcMs);
  const work = getWorkStatus(local);
  const nextTransition = findNextTransition(location.timeZone, utcMs, referenceTimeZone);

  return {
    location,
    utcMs,
    local,
    offsetMinutes,
    utcOffsetLabel: formatUtcOffset(offsetMinutes),
    diffMinutes,
    diffInfo,
    dayDiff,
    dst,
    work,
    nextTransition,
  };
}
