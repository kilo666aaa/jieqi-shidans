# 2026-11-30 Cloudflare AI 接入

- Worker 按运行时绑定读取密钥，固定 DeepSeek Flash 普通问答，保留流式返回。
- 限制请求来源、路由、体积、对话内容和输出长度，启用访客与服务两层限流。
- 配置团队地址后，团队通道优先于原 WorkBuddy 通道。个人密钥优先级仍最高。
- Worker 已部署，Secret 已配置，团队地址已写入本地前端。真实请求返回 HTTP 200 及完整流式结束标记。用公开站点的浏览器会话临时加载本地 ai.js，真实问答成功。GitHub Pages 待团队发布。

- 首次真实请求的 502 定位到 Workers 不支持 fetch 的 redirect: error。改用 manual，拒绝上游重定向。
