import content from './content.json' with { type: 'json' }

/** The guides, drops, gear lists and talents on this page: their number and the day they were made. */
export const guideData: { number: number; date: string } = content
export const guideDataLabel = (en: boolean) => (en ? 'Guide data ' : '攻略数据 ') + guideData.date
