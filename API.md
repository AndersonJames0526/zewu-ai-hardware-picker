## 新版服务与 API

在项目目录用 Node.js 22 或以上运行 node serve.mjs，打开 http://127.0.0.1:4317/ 。新版入口是根目录 index.html。app 和 dist 保留旧演示。页面默认本地计算，可离线用。GitHub Pages 只托管静态页面。API 需独立运行 Node 服务，默认仅本机使用。公开部署前请限制静态文件目录、配置 HTTPS 和限流。

- GET /api/v1/health 返回状态、数量与分类
- GET /api/v1/products?category=headphones&maxPrice=200&q=Redmi 支持可选分类、最高参考价和关键词。分类为 headphones、robots、locks。
- GET /api/v1/products/{id} 使用列表返回的 id 查询详情
- POST /api/v1/recommend 使用 application/json，例如 {"history":["200元以内的通勤耳机"],"query":"要双设备连接"}。history 可省略，最多 5 条，每条及 query 最多 300 字。请求上限 16 KB。每次独立计算，不保存会话。

服务启动时读取首页前七段内联脚本，变动脚本顺序时同步检查 api.mjs 和 check-pages.mjs。修改数据后重启。运行 node check-pages.mjs 和 node check-api.mjs 验证，后者使用本地端口 19571。

