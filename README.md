# Vibe Cooking

一个陪你安静做完一顿饭的台面网页。

## 当前料理库（V1 首发 6 道，5 道独立成餐）

1. **番茄鸡蛋乌冬**（18 分钟 · 一口深锅 · 独立正餐）
2. **黄油香煎口蘑**（12 分钟 · 平底锅 · 快手暖菜）
3. **奶油蘑菇意面**（22 分钟 · 煮面锅 + 平底锅 · 独立正餐）
4. **洋葱滑蛋盖饭**（16 分钟 · 一口小平底锅 · 独立正餐）
5. **日式暖锅咖喱饭**（28 分钟 · 一口深锅 · 独立正餐 · 14 分钟慢炖等待陪伴）
6. **香蕉肉桂法式吐司**（14 分钟 · 平底锅 · 独立早午餐）

- 六张主图均由 AI 生成，以 1120 × 840 的 WebP 格式存放在 `public/media/`。
- 四步闭环：今晚提案（含 `?recipe=` 独立链接与 6 道目录）→ 开火前准备 → 1 米可读台面烹饪模式（等待进度线、绝对时间单计时器、防息屏与刷新恢复）→ 声景淡出收尾。
- 详见 [docs/v1-consensus.md](./docs/v1-consensus.md)。

## 本地开发与验证

```bash
pnpm install
pnpm dev
pnpm typecheck
pnpm test
pnpm build
```

## 部署至 Cloudflare Pages（外部 DNS CNAME）

- 构建命令：`pnpm build`
- 输出目录：`dist`
- 静态缓存头已配置于 `public/_headers`（指纹资源 `immutable`，`index.html` 重新验证）。
- 子域名绑定顺序（防 `522`）：先验证 `*.pages.dev` 生产部署 → 在 Cloudflare Pages 绑定 `cook.deepinagi.com` → 在阿里云 DNS 添加 `cook` CNAME 指向 `<project>.pages.dev`（不改动 `@` / `www` / MX 及根域 NS）。
