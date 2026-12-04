# 小幽素材清单

目录约定：

- `poses/`：全身姿态（单图或序列帧）
- `expressions/`：表情叠加（眼睛、脸红、汗滴等）
- `fx/`：特效叠加（闪光、爱心、速度线等）
- `layers/`：现有分层原画，不要随意改名

## 全身姿态

规格：

- 644×1080 透明 PNG
- 角色水平居中，x≈332
- 脚底对齐 y≈1003，角色高度约 902px
- 不要画小幽灵（幽灵是独立个体）
- 服装、发色、画风与现有原画保持一致

建议文件名：

- `poses/lifted.png` 被提腰悬空（双臂自然下垂）
- `poses/held.png` 被抓手/抓腿悬空
- `poses/peek.png` 探头
- `poses/joy.png` 开心
- `poses/panic.png` 惊慌
- `poses/fall-1.png` / `fall-2.png` / `fall-3.png` 下落序列帧

在 `manifest.json` 注册：

```json
{
  "clips": {
    "held": { "type": "pose", "src": "/mascot/poses/held.png" },
    "peek": { "type": "pose", "src": "/mascot/poses/peek.png" },
    "fall": {
      "type": "frames",
      "fps": 12,
      "loop": false,
      "frames": ["/mascot/poses/fall-1.png", "/mascot/poses/fall-2.png", "/mascot/poses/fall-3.png"]
    }
  }
}
```

对齐偏差用 `align` 微调，单位是原画布像素：

```json
{ "type": "pose", "src": "/mascot/poses/held.png", "align": { "x": 0, "y": 0, "scale": 1 } }
```

注意：图片没准备好时不要提前注册，否则会切到空白图。

## 表情 / 特效叠加

规格：

- 推荐直接画成 644×1080 全画布透明 PNG，`left/top/width` 保持默认即可。
- 也可以是局部小图，用 `left/top/width` 百分比定位（相对 644×1080 画布）。
- 透明背景，不要带角色本体。

注册格式：

```json
{
  "expressions": {
    "pat": {
      "src": "/mascot/expressions/pat.png",
      "when": "pat",
      "left": 0,
      "top": 0,
      "width": 100,
      "enabled": true
    }
  },
  "fx": {
    "heart": {
      "src": "/mascot/fx/heart.png",
      "when": "pat",
      "left": 40,
      "top": 10,
      "width": 20,
      "enabled": true
    }
  }
}
```

- `enabled: false` 时不会加载，也不会 404。
- 支持的 `when`：`pat`（摸头）、`sleep`（犯困）、`lifted`（被提起）、`swing`（甩飞）、`always`（常驻）。
- 表情画在头部层，会跟着头一起转；特效画在角色层上方，不跟头转。

## 当前状态映射

- `idle`：分层原画（程序动画）
- `lifted`：整图姿态
- `swing`：程序动画（分层 + 倾斜/拖尾/速度线）
- `peek` / `held`：manifest 里注册后，对应状态会自动切换
- `joy` / `panic` / `fall`：暂时没有状态映射，需要再加；图片可以先做

## 内置程序特效（不需要图片）

- 完成/开心（happy）：星星闪光 + 爱心，约 1.8 秒
- 摸头：爱心，配合脸红
- 甩飞：汗滴 + 惊叹号
- 犯困：zzZ

这些由代码和 CSS 驱动。manifest 里的 `expressions` / `fx` 用于额外 PNG，两者可以叠加。

## 一致性建议

- 固定同一张角色参考图、同一套提示词、同一画布尺寸批量生成。
- 全身姿态优先控制在 6–8 张，靠表情和特效叠加增加变化。
- 每张图先检查：服装、发色、脸型、身高、脚底位置是否一致。
