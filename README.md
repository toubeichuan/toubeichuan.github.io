# Jianfeng Pang · 庞剑峰 — Personal Homepage

庞剑峰的个人学术主页。内容在一个页面中展示，涵盖个人介绍、教育、论文、经历、工程项目、奖项、技能和摄影作品。

当前基于 [senli1073/academic-homepage-template](https://github.com/senli1073/academic-homepage-template) 定制，沿用其 Bootstrap 页面基础、YAML 配置和浏览器端 Markdown 加载机制。个人样式、图文项目卡片、Gallery 和本地启动工具为本项目的定制内容。

**当前只在本地运行，尚未上传 GitHub 或发布。**

## 本地预览

需要 Python 3.9 或更新版本；日常预览不需要 Ruby、Jekyll、Node.js，也不需要构建。

在 macOS 中双击 `start-local.command`，或在项目目录运行：

```bash
python3 bin/serve.py
```

浏览器访问 **[http://127.0.0.1:4000/](http://127.0.0.1:4000/)**。终端保持开启，按 Ctrl+C 停止。修改内容后刷新页面即可。

- 服务仅绑定本机地址 `127.0.0.1`。
- 页面通过 HTTP 加载 Markdown，请通过上面的地址查看。
- 本地服务器只提供网页所需资源；README、内部说明和启动脚本不作为网页资源提供。
- 旧的 `/cv/`、`/projects/`、`/gallery/`、`/publications/` 本地地址会跳转到当前首页对应位置。
- 核心样式、Bootstrap、Markdown 和 YAML 解析器均随项目保存在本地。

页面默认跟随系统自动切换浅色 / 深色。导航栏的 **Auto / Light / Dark** 可切换模式，浏览器会记住选择；选择 Auto 后会继续实时跟随系统。相关实现位于 `static/js/theme.js` 和 `static/css/personal.css`。

## 页面内容

| 顺序 | 栏目            | 编辑位置                                    |
| ---- | --------------- | ------------------------------------------- |
| 1    | About           | `contents/home.md`                          |
| 2    | Education       | `contents/education.md`                     |
| 3    | Research Paper  | `contents/research.md`                      |
| 4    | Experience      | `contents/experience.md`                    |
| 5    | Projects        | `contents/projects.md`                      |
| 6    | Honors & Awards | `contents/awards.md`                        |
| 7    | Skills          | `contents/skills.md`                        |
| 8    | Gallery         | `contents/gallery.md`、`_data/gallery.json` |

姓名、栏目标题、顺序和导航统一在 `contents/config.yml` 配置。左侧个人信息栏的姓名、学校、所在地和邮箱也在该文件的 `profile` 中维护。导航链接采用 `#education` 等页内锚点。

当前 SemTex 标注为 **SIGGRAPH Asia 2026 Technical Communications，Accepted**，会议类别由本人提供；论文公开链接、DOI 和论文预览图尚待补充。

经历中的 **Casual Assistant** 对应梅西大学课程作业批改与反馈工作，正文保留具体课程与工作范围。

## 项目结构

```text
.
├── index.html                  # 页面框架与 Gallery 对话框模板
├── contents/
│   ├── config.yml              # 页面配置与栏目顺序
│   └── *.md                    # 各栏目正文
├── static/
│   ├── assets/img/
│   │   ├── jianfeng-pang.png    # 首页个人照
│   │   └── projects/           # 魔方机器人照片、工赛机器人设计图
│   ├── css/
│   │   ├── styles.css          # 模板提供的 Bootstrap 样式
│   │   ├── main.css            # 模板样式
│   │   └── personal.css        # 本站排版、个人照与项目卡片
│   └── js/
│       ├── scripts.js          # YAML / Markdown 加载与导航
│       └── gallery-init.js     # 正文加载后挂载 Gallery
├── assets/
│   ├── css/gallery.css         # 照片墙与大图查看样式
│   ├── js/                     # Gallery 界面与数据处理
│   └── gallery/                # 导入照片后生成
├── _data/gallery.json          # 摄影作品清单
├── bin/
│   ├── serve.py                # 本地 HTTP 服务
│   └── import-gallery.py       # 批量导入摄影作品
├── docs/GALLERY.md             # Gallery 使用说明
├── tests/                     # 内容加载、图库分页等检查
├── start-local.command         # macOS 启动入口
└── LICENSE                     # 原模板 MIT 许可证
```

## 修改文字和图片

### 文字

一般正文直接编辑 Markdown 文件。项目区使用 HTML 卡片，便于保持图片、日期、贡献和结果在同一视觉区块中。每个项目对应一个 `<article class="project-card">`，可整体复制后修改标题、ID、文字与图片路径。

站内正文会经过 HTML 清理：脚本、样式、表单和事件属性不会直接执行。样式放在 `static/css/personal.css`，交互代码放在对应 JavaScript 文件中。

### 个人照与项目图

- 首页个人照：`static/assets/img/jianfeng-pang.png`。
- 魔方机器人：`static/assets/img/projects/cube-solving-robot.jpg`。
- 工赛物流机器人：`static/assets/img/projects/logistics-robot.png`。

图片在页面中保持原比例，使用圆角展示。项目图可点击查看大图，移动端自动切换为上下排列。更换尺寸不同的图片时，同时更新对应 `img` 的 `width`、`height` 和描述图片内容的 `alt`。个人照现在位于 `index.html` 的侧栏中。

## 添加摄影作品

Gallery 面向**风光摄影和人像摄影**。项目图片与摄影作品分别管理；当前摄影清单仍为空。

批量导入需要安装了 Pillow 的 Python 环境：

```bash
python3 -m pip install Pillow
python3 bin/import-gallery.py /你的照片目录 --album "Landscape"
python3 bin/import-gallery.py /你的人像照片目录 --album "Portrait"
```

也可以使用本机已有 Pillow 的 Codex Python 环境，具体路径见 [Gallery 使用说明](docs/GALLERY.md)。

导入工具支持 JPEG、PNG、WebP、TIFF；原文件不修改。工具会：

- 按文件内容去重。
- 生成 WebP 大图和适配屏幕尺寸的缩略图。
- 去除导出图片中的 EXIF/GPS 元数据。
- 向 `_data/gallery.json` 追加条目。

随后编辑条目的 `title`、`alt`、`album`、`date`、`location`。标题、日期和地点可留空，图片说明建议按实际内容填写。

图库每批加载 24 张缩略图，大图按需加载；支持相册筛选、键盘左右切换、手机滑动、Escape 关闭以及焦点恢复。详细操作见 [docs/GALLERY.md](docs/GALLERY.md)。

## 检查

检查需要 Node.js，但预览网站无需 Node.js，也无需安装 npm 依赖：

```bash
node tests/homepage-content.test.js
node --test tests/gallery-model.test.mjs
node --check static/js/scripts.js
node --check static/js/gallery-init.js
node --check assets/js/gallery.js
python3 -m py_compile bin/serve.py bin/import-gallery.py
```

内容检查覆盖栏目顺序、Markdown 解析、本地图片和资源引用；图库检查覆盖大集合分页、相册筛选和异常数据。检查通过不代表已经进行了浏览器视觉或交互测试。

## 后续维护

- SemTex 的 DOI、论文链接或预览图公开后，补充到 `contents/research.md`。
- 首页联系方式显示为 `toubeichuan [at] outlook.com`；学术账号、导师与实验室信息确认后再补充。
- 目前 `robots.txt` 禁止抓取；准备正式发布时再调整。
- 原 al-folio 版本保留在同级的 `personal-homepage-al-folio-backup`，当前网站不依赖该目录。
- 精简启动说明见 [LOCAL_SETUP.md](LOCAL_SETUP.md)，资料待办见 [INFORMATION_NEEDED.md](INFORMATION_NEEDED.md)。

## 来源与许可证

原模板：[senli1073/academic-homepage-template](https://github.com/senli1073/academic-homepage-template)，其样式基础来自 [Start Bootstrap New Age](https://github.com/StartBootstrap/startbootstrap-new-age)。保留原作者的版权声明和 [MIT 许可证](LICENSE)。

本站姓名、教育和经历等内容来自本人资料及确认；个人照和项目图由本人提供。

## 个人信息侧栏

桌面端左侧集中显示照片、学校、所在地和邮箱，正文位于右侧；手机端将资料栏移到正文上方。邮箱以 `[at]` 显示。

在 `contents/config.yml` 的 `profile` 中填写 `github` 和 `scholar` 的本人 HTTPS 主页地址，保存刷新后会显示对应图标链接。留空时隐藏该项。示例网站作者的账号不会作为个人账号使用。

侧栏图标来自 Bootstrap Icons，版权及 MIT 许可保存在 `static/assets/icons/LICENSE`。
