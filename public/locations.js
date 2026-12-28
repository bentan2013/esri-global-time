/**
 * Esri 全球研发中心地点配置数组（按页面展示顺序排列）
 *
 * 增删地点只需直接修改本数组即可：
 * - id: 唯一标识符
 * - nameZh: 中文城市名
 * - nameEn: 英文城市名
 * - timeZone: IANA 标准时区名（所有时差和夏令时切换均由 Intl API 动态计算）
 * - badge: 可选的置顶/角色说明（如"我们所在地"、"总部"）
 * - isReference: 是否作为时差与日期对比的基准城市（默认北京）
 * - isPinned: 是否置顶展示在首行核心区域
 */
export const LOCATIONS = [
  {
    id: 'beijing',
    nameZh: '北京',
    nameEn: 'Beijing',
    timeZone: 'Asia/Shanghai',
    badge: '我们所在地',
    isReference: true,
    isPinned: true,
  },
  {
    id: 'redlands',
    nameZh: '雷德兰兹',
    nameEn: 'Redlands',
    timeZone: 'America/Los_Angeles',
    badge: '总部',
    isPinned: true,
  },
  {
    id: 'melbourne',
    nameZh: '墨尔本',
    nameEn: 'Melbourne',
    timeZone: 'Australia/Melbourne',
  },
  {
    id: 'new-delhi',
    nameZh: '新德里',
    nameEn: 'New Delhi',
    timeZone: 'Asia/Kolkata',
  },
  {
    id: 'zurich',
    nameZh: '苏黎世',
    nameEn: 'Zurich',
    timeZone: 'Europe/Zurich',
  },
  {
    id: 'stuttgart',
    nameZh: '斯图加特',
    nameEn: 'Stuttgart',
    timeZone: 'Europe/Berlin',
  },
  {
    id: 'vienna',
    nameZh: '维也纳',
    nameEn: 'Vienna',
    timeZone: 'Europe/Vienna',
  },
  {
    id: 'paris',
    nameZh: '巴黎',
    nameEn: 'Paris',
    timeZone: 'Europe/Paris',
  },
  {
    id: 'barcelona',
    nameZh: '巴塞罗那',
    nameEn: 'Barcelona',
    timeZone: 'Europe/Madrid',
  },
  {
    id: 'edinburgh',
    nameZh: '爱丁堡',
    nameEn: 'Edinburgh',
    timeZone: 'Europe/London',
  },
  {
    id: 'cardiff',
    nameZh: '卡迪夫',
    nameEn: 'Cardiff',
    timeZone: 'Europe/London',
  },
  {
    id: 'ottawa',
    nameZh: '渥太华',
    nameEn: 'Ottawa',
    timeZone: 'America/Toronto',
  },
  {
    id: 'arlington-dc',
    nameZh: '阿灵顿/华盛顿',
    nameEn: 'Arlington, DC',
    timeZone: 'America/New_York',
  },
  {
    id: 'portland-or',
    nameZh: '波特兰',
    nameEn: 'Portland, OR',
    timeZone: 'America/Los_Angeles',
  },
];

export const REFERENCE_LOCATION =
  LOCATIONS.find((loc) => loc.isReference) || LOCATIONS[0];
