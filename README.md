# 日迹 (Riji)

全 Cloudflare 生态托管的纯私密个人碎片日记应用。无第三方服务器、无前端构建依赖，开箱即用。

## 特性

- **全站纯私密（Cloudflare Access 双层鉴权）**
  - 边缘层由 Cloudflare Access (Zero Trust) 拦截未登录访问。
  - Worker 层对 `Cf-Access-Jwt-Assertion` / `CF_Authorization` 做 RS256 JWKS 验签并校验 `iss`、`aud` 与 `OWNER_EMAIL`，防止绕过。
- **极简碎片流 + 日历联动**
  - 按日期锚点聚合时间线，支持 Markdown、CJK `#标签` 自动解析、地点标记（一键 GPS 逆地理编码 + Cloudflare 边缘城市回退 + 手动编辑与按地点筛选）、置顶、历史上的今天、FTS5 全文搜索、回收站恢复以及 Markdown / JSON 一键导出。
  - 侧栏集成交互式月历与 20 周活跃热力图，支持浅色 / 深色模式切换。
- **无损原图与 50 MB 以下视频存储（Cloudflare R2 / 可选对接外部图床）**
  - 支持粘贴、拖拽与选择图片或视频（≤ 50 MB）上传，前端不压缩、不转码，视频支持流式 Range 播放与灯箱原文件下载。
  - 默认模式：服务端校验二进制魔数（拒绝 SVG），按原生 Web Crypto MD5 命名存储到私密 R2 桶 `images/<md5>.<ext>`，自动去重、引用归零时安全清理孤立原图，通过私密鉴权接口 `/api/media/<md5>.<ext>` 强缓存分发。
  - 可选图床模式：配置 `PICS_BUCKET`、`PICS_CDN_BASE_URL`（及可选 `PICS_DB`、`PICS_DEFAULT_TAG`）后，上传的无损原图将按 `<md5>.<ext>` 直接写入同账号图床 R2 与 D1 并返回外链，删除日记时保留图床原图。
- **AI 回忆与周期总结（Workers AI + Vectorize）**
  - 写入碎片时异步生成 `@cf/baai/bge-m3` 1024 维多语言向量写入 Vectorize。
  - **AI 回忆**：融合向量召回与 D1 关键词检索，自然语言问答过去记录并附带可跳转原文的日期出处；单条碎片支持一键查看「相似记忆」。
  - **周期总结**：支持手动或 Cron 自动生成周报、月报与自定义区间总结（默认 `@cf/zai-org/glm-4.7-flash`，自动回退 `@cf/meta/llama-3.3-70b-instruct-fp8-fast`），每周日同步备份 Markdown + JSON 快照到 R2 `backups/`。

## 架构与目录

```text
.
├── migrations/
│   ├── 0001_init.sql             # D1 表结构与 SQLite FTS5 全文索引
│   ├── 0002_media_public_url.sql # 外链图床 URL 字段迁移
│   └── 0003_entry_location.sql   # 日记地点名称与经纬度字段迁移
├── public/                    # 零构建原生 ES Modules 前端（Workers Static Assets）
│   ├── index.html             # 公开封面首页（点击登录后跳转 /app）
│   ├── app.html               # 受保护的日记主应用界面（/app）
│   ├── styles.css
│   ├── app.js
│   ├── markdown.js
│   ├── manifest.json
│   └── icon.svg
├── src/
│   ├── worker.js              # REST API、R2 媒体代理、导出与 Cron 定时任务
│   ├── auth.js                # Cloudflare Access RS256 JWT (JWKS) 验签
│   ├── ai.js                  # Workers AI + Vectorize 嵌入、混合召回与周期总结
│   └── utils.js               # MD5、无损图片魔数检测、CJK 标签解析与时区日期工具
├── wrangler.example.jsonc     # Cloudflare Workers 配置模板
└── LICENSE                    # MIT + NO CLAUDE License (MITNC-1.0)
```

## 自托管部署（全部使用 Cloudflare 资源）

### 1. 复制配置文件

```bash
cp wrangler.example.jsonc wrangler.jsonc
```

`wrangler.jsonc` 已加入 `.gitignore`，可放心填写个人配置。

### 2. 创建 Cloudflare 资源

```bash
# 1) 创建 D1 数据库并执行迁移
npx wrangler d1 create riji-diary
# 将返回的 database_id 填入 wrangler.jsonc
npx wrangler d1 execute riji-diary --remote --file=migrations/0001_init.sql
npx wrangler d1 execute riji-diary --remote --file=migrations/0002_media_public_url.sql
npx wrangler d1 execute riji-diary --remote --file=migrations/0003_entry_location.sql

# 2) 创建 R2 私有存储桶
npx wrangler r2 bucket create riji-diary-media

# 3) 创建 Vectorize v2 向量索引及元数据索引
npx wrangler vectorize create riji-diary-vec --dimensions=1024 --metric=cosine
npx wrangler vectorize create-metadata-index riji-diary-vec --property-name=year --type=number
npx wrangler vectorize create-metadata-index riji-diary-vec --property-name=month --type=string
npx wrangler vectorize create-metadata-index riji-diary-vec --property-name=entry_date --type=string
```

### 3. 配置 Cloudflare Access

1. 在 Cloudflare Zero Trust → **Access** → **Applications** 新建 Self-hosted 应用，绑定你的自定义域名（如 `diary.example.com`）。
2. 在 **Destinations → Manage public paths** 中仅放行公开封面页所需路径：`/`、`/icon.svg`、`/manifest.json`，其余路径（`/app`、`/api/*` 及脚本样式）全部受 Access 保护。
3. 添加 Allow 策略，仅允许你的个人邮箱登录（如使用 One-time PIN 邮箱验证码）。
4. 复制应用的 **Application Audience (AUD) Tag** 与你的 Team Domain（`<team>.cloudflareaccess.com`），连同你的 `OWNER_EMAIL` 和自定义域名填入 `wrangler.jsonc`。

### 4. 部署上线

```bash
npx wrangler deploy
```

> 定时任务（`triggers.crons`）默认按东八区（`TIMEZONE_OFFSET_MINUTES = 480`）配置：每周日 23:00 自动生成周总结并备份至 R2 `backups/`，每月 1 日 00:00 自动生成上月总结；可根据时区在 `wrangler.jsonc` 中调整。

## 许可证

本项目采用 **MIT + NO CLAUDE License (MITNC-1.0)**（`LicenseRef-MITNC-1.0`）开源，详见 [LICENSE](./LICENSE)。
