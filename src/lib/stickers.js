// 「计划通」自绘贴纸：统一印章风格，不再使用系统 emoji
export const STICKER_KEYS = [
  'stamp', 'sun', 'moon', 'book', 'bulb', 'headphones', 'coffee',
  'tomato', 'note', 'pencil', 'star', 'flame', 'cat', 'fish',
]

export const isStickerKey = (v) => STICKER_KEYS.includes(v)
