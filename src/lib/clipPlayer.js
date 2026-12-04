// 极简 2D 姿态 / 序列帧播放器
// ------------------------------------------------------------
// 只负责「当前该显示哪张图、播放到第几帧」，DOM 渲染交给组件。
//
// clip 三种类型：
//   { type: 'layered' }                              分层程序动画（现有 Mascot2D）
//   { type: 'pose', src }                            单图姿态
//   { type: 'frames', fps, loop, frames: [src...] }  序列帧（loop=false 时停在最后一帧）
//
// 未来加动作只需要在 CLIPS 里加条目，不改播放逻辑。
export function createClipPlayer(clips, initial = 'idle') {
  const player = {
    current: '',
    clip: null,
    useImage: false,   // true: 用图片层；false: 用分层程序动画
    src: '',           // 当前应显示的图片
    frame: 0,
    time: 0,
    done: false,

    play(name) {
      if (!name || name === player.current) return
      const clip = clips[name]
      if (!clip) return
      player.current = name
      player.clip = clip
      player.time = 0
      player.frame = 0
      player.done = false
      player.useImage = clip.type !== 'layered'
      player.src = clip.type === 'pose'
        ? clip.src
        : (clip.type === 'frames' && clip.frames?.length ? clip.frames[0] : '')
    },

    update(dt) {
      const clip = player.clip
      if (!clip || clip.type !== 'frames' || clip.done) return
      const frames = clip.frames || []
      if (frames.length <= 1) return

      const fps = clip.fps || 12
      const stepTime = 1 / fps
      player.time += dt
      while (player.time >= stepTime) {
        player.time -= stepTime
        if (player.frame < frames.length - 1) {
          player.frame++
          player.src = frames[player.frame]
        } else if (clip.loop) {
          player.frame = 0
          player.src = frames[0]
        } else {
          player.done = true
          break
        }
      }
    },
  }

  // 预加载所有图片，避免切帧时闪白
  Object.values(clips).forEach((clip) => {
    if (clip.type === 'pose' && clip.src) {
      const img = new Image()
      img.src = clip.src
    }
    if (clip.type === 'frames' && clip.frames) {
      clip.frames.forEach((src) => {
        const img = new Image()
        img.src = src
      })
    }
  })

  player.play(initial)
  return player
}
