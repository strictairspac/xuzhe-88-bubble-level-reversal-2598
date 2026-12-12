# 衡泡教室·水平尺翻面校准

衡泡教室的 3 位工艺课教师准备六把水平泡练习尺。过去调平时只读一向，台面偏斜与仪器零偏混在一起，正反向符号也容易记反。助教逐站沿同一台面旋转尺体 180° 记录两笔，以复算零偏后给学生留下演示样表。

## 业务模块

1. 翻面教案
2. 正反读值
3. 零偏分离
4. 讲义交班
5. 演算对照

核心数据包括 练习量具、翻面试次、零偏复核记录。

## 浏览器计算

以每把尺自身刻度正向记录读值。正放坐标 = 台面斜度读数 + 尺自身零偏，反向坐标 = −台面斜度读数 + 尺自身零偏。平均值给出仪器零偏，半差给出台面斜度。两次读值均以格为单位乘灵敏度。格值不确定度给出最坏边界，不替代实地标定。

预置方案和演示资料由 `src/domain/` 提供。记录、演算快照和交接凭证存入当前站点的浏览器存储。每次演算保存输入名称、参数和结果，已有签发记录可随结果导出 JSON。首次打开时装载样例，刷新时保留浏览器状态。

## 使用方式

```sh
docker compose up -d --build --wait
```

访问 http://localhost:18872。可在命令前添加 `FRONTEND_PORT=其他端口`。容器运行生产版静态页面，NGINX 对前端路由做回落。结束使用后执行 `docker compose down`。

本地开发使用 Node.js 22.23.4。执行 `npm ci` 和 `npm run dev`，生产构建执行 `npm run build`。

| 演示身份 | 录入记录 | 运行演算 | 签发 | 导出签发凭证 |
|---|---|---|---|---|
| 录入员 | 是 | 是 | 否 | 是 |
| 复核员 | 否 | 是 | 是 | 是 |
| 访客 | 否 | 否 | 否 | 否 |

这些身份用于离线演示流程和页面权限。同一浏览器站点上的人可通过页面切换身份，生产部署需要另行引入身份验证才能强制实施访问控制。

## 业务演练

1. 08:30 标记 A 尺靠窗头的刻度正方向。
2. 读出台面正放及反放的气泡中心。
3. 为窄格水平泡核对格值。
4. 按教学允许零偏完成六次分离。
5. 切换精细复验，考虑读值误差后分出需重复测量的尺。
6. 保存仪器零偏与台面斜度各自的数值。
7. 在「零偏分离」页下方的课后讲评单核对完课场数、待复测尺次与用时第 95 百分位，必要时换一场留作全班重讲。

## 技术栈

Vue 3.5.47, Vue Router 5.6.1, Pinia 4.1.0, Element Plus 2.14.9, Vite 8.4.1, TypeScript 6.0.3, Node.js 22.23.4, Web Storage, NGINX, Docker Compose

## 目录结构

```text
src/                         浏览器端应用
  main.ts                    挂载 Vue、Pinia、路由和 Element Plus 组件
  Shell.vue                  全局导航与演示身份切换
  router.ts                  五个业务页面的路由与默认跳转
  store.ts                   Pinia 工作区状态与更新订阅
  library.ts                 Element Plus 按钮与状态标签封装
  library-components.d.ts    全局组件的模板类型声明
  domain/                    本项目的业务数据和计算
    records.ts               「正反读值」的录入字段与初始样例
    controls.ts              「零偏分离」的参数与对比方案
    analysis.ts              用正反向气泡位移分离台面斜率与水平泡零偏
    review.ts                课后讲评单：完课场数、待复测尺次、用时百分位与代表班级
  pages/                     路由页面
    Overview.vue             「翻面教案」的示例图与当前进度
    Records.vue              「正反读值」的维护、检索和分组筛选
    Workbench.vue            「零偏分离」的参数调整、选样、复核结果与课后讲评单
    ReviewSheet.vue          零偏分离页下方的课后讲评单，可换场次并跨页恢复
    Handoff.vue              「讲义交班」的历史、签发与凭证下载
    Compare.vue              「演算对照」对照两次演算的参数、输入、指标和发现
  components/                跨页面的界面组件
    FieldInput.vue           按字段类型显示数值、文本或选项输入
    MetricsStrip.vue         显示关键指标及读数口径
    PlotPanel.vue            把计算结果绘制成条形图或几何图
    RecordEditor.vue         编辑记录与确认删除
    RecordTable.vue          显示业务明细并进入编辑
    ResultPanel.vue          组织计算结论、指标、图表与逐项发现
    ScenarioPicker.vue       切换业务预设
    SectionHead.vue          统一页面标题与操作区
  core/                      共享数据模型与本地工作流
    types.ts                 录入记录、计算结果、快照和身份类型
    workspace.ts             项目信息、路由路径、角色权限与数字显示
    state.ts                 协调记录更新、演算与交接签发
    storage.ts               站点隔离存储、样例装载与读写保护
    validation.ts            字段范围、选项和输入转换规则
    records.ts               记录查找、分组与选样
    exports.ts               创建和下载交接 JSON
  styles/                    界面样式
    base.css                 配色、字体、表单元素与通用样式
    layout.css               导航、页面栅格和响应式布局
    results.css              指标、分析图和复核结果的样式
brief.json                   场景信息、页面标题、主题色与演示流程
index.html                   Vite 应用入口文档
package.json                 运行脚本与锁定的直接依赖
package-lock.json            npm ci 使用的完整依赖锁
vite.config.ts               Vue 插件及生产构建配置
tsconfig.json                TypeScript 和 Vue 模板类型检查配置
Dockerfile                   Node.js 构建与 NGINX 静态发布
compose.yaml                 前端服务、监听端口与健康检查
nginx.conf                   静态资源缓存、健康检查和前端路由回落
.env.example                 前端端口 FRONTEND_PORT 的配置样例
.dockerignore                排除依赖、日志和本地构建目录
.gitignore                   排除本地开发产物与环境文件
```
