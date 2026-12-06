# No Menu 1.4.0

## 2026-12-07 iOS 生产 OTA

产品负责人确认 Taplist iOS 已通过 `production` 渠道发布本次 OTA。

- 从酒吧酒单或酒款库进入详情页，轻点海报可查看完整图片，再点图片或右上角 × 即可关闭。长按海报不弹出菜单。
- 「我的 → 关于」已移除电话入口，中英文联系方式统一为微信号 `nomenuapp`。
- 首页搜索酒吧时，若键盘遮住输入框，页面会自动滚动，让输入框保持可见。

发布前已通过 TypeScript 检查和海报预览回归测试。海报手势及键盘弹出、收起后的布局仍待真机复核。

## 2026-11-30 发布记录

产品负责人确认 TestFlight 测试通过，iOS `1.4.0` 已通过 App Store 审核并上线。同日，微信小程序 [1.5.4](../../../no-menu-miniprogram/docs/releases/2026-11-30-v1.5.4.md) 已通过微信审核并上线。上一 iOS 正式版为 `1.3.2`（build 48）。

EAS 最近完成的生产构建为 [`1.4.0 (53)`](https://expo.dev/accounts/askar.alim/projects/no-menu-app/builds/c4f1307b-39f2-44ab-be20-881ff9efe51b)。此次确认到版本级别，ASC 实际选中的构建号未单独核对。

本版覆盖按城市搜索、酒厂与风格组合查询、按日和门店浏览最新上新，以及月度 TAP 回看和门店打卡日期编辑。ECS 新搜索采集已部署，Taplist `1.4.0` 正式版已核对到 10 次搜索完成和 2 次结果点击。见 [正式版收数与后续事项](../../docs/SEARCH_ECS_REFACTOR_2026-11-22.md#正式版收数与后续事项)。

## 构建历史

首个 iOS 发布候选为 build 49。签名安装包内置新版搜索、月度 TAP 历史和门店记录日期编辑。生产 OTA 使用 `production` channel 和 fingerprint runtime。

## 此版本新增内容

在「我的 TAP」打开酒款，可修改这款酒在某家酒吧的记录日期。按月份回看喝过的酒款，也可以在搜索页切换城市，查找酒款、酒厂和酒吧。

## What’s New

Open a beer in My TAP to change the date you tried it at a particular bar. Browse your TAP history by month, or switch cities in Search to find beers, breweries and bars.

## 酒厂名称与搜索联调

新版 Taplist 和小程序默认按关联酒厂 ID 展示规范名。Taplist 可设置 `EXPO_PUBLIC_CANONICAL_BREWERIES=0`、小程序可设置 `canonicalBreweries: false` 切回旧接口。新版搜索 Worker 的配置模板启用 `CANONICAL_BREWERIES=1`，发布时核对环境文件中的覆盖值。上海搜索「赤耳」后打开酒厂，对照酒厂列表和详情的名称与在售酒款。

## 核验与提交

在「我的 TAP」打开一款有门店记录的酒，点「修改日期」，选择此前月份并保存。核对详情、月度列表和分享图显示新日期，同款酒的其他门店保留原日期。检查取消编辑和禁止选择未来日期。

2026-11-26 的 build 49 首次上传被 Apple 拒绝，原因为开发者协议缺失或已过期。该条保留为旧构建历史。

[原延期记录](CONSUMER_TAP_HISTORY_ROLLOUT_2026-10-25.md#明确延期) · [生产构建](https://expo.dev/accounts/askar.alim/projects/no-menu-app/builds/c92a214f-9bb9-4eae-b840-346ec493fc98) · [ASC 上传记录](https://expo.dev/accounts/askar.alim/projects/no-menu-app/submissions/0ab18770-62ed-4090-b725-0d69667a9e76)

## 2026-11-28 提审填写稿（历史）

线上为 No Menu 1.3.2（48），新建 iOS 版本填 1.4.0，Bundle ID 为 `com.nomenuapp.taplist`，ASC App ID 为 `6771324382`。本地 iOS buildNumber 为 50，production 开启自动递增。提交时选含本次改动且已通过真机验收的实际构建号。11 月 26 日的 build 49 早于本次全部上新分组。

### 简体中文

| 字段 | 可填写内容 |
|---|---|
| 名称 | No Menu |
| 副标题 | 查精酿酒单，记下喝过的酒 |
| 推广文本 | 想知道哪家酒吧刚上了新酒？按日期和门店翻看最近上新，或搜一搜喜欢的酒厂和风格。喝过的酒可以按月回看，也可以补改记录日期。 |
| 关键词 | 啤酒,酒吧,生啤,酒头,酒厂,上新,酒花,拉格,世涛,IPA,打卡,品饮 |

**描述**

No Menu 收录参与酒吧的公开酒单。出门前，看看哪家有你想喝的那款酒。

在「今晚」选一座城市，打开酒吧酒单，查看酒厂、风格、酒精度和门店公开的价格。想尝点新的，可以打开「全部上新」，按日期看最近 14 天都有哪些酒吧上了新酒。同一家店当天上了几款，会列在一起。

在「搜索」输入酒名、酒厂、风格或酒吧名称。也可以把酒厂和风格一起搜，看看当前城市有哪些店在售。

遇到喜欢的酒，点「喝过」，把酒款和门店记进「我的 TAP」。按月翻看自己的记录，也能修改某款酒在某家店的记录日期。

酒单、价格及供应情况以门店现场为准。请在达到当地法定饮酒年龄后使用。

**此版本新增内容**

• 「全部上新」按日期和门店整理，同一家酒吧当天上了哪些酒，一次看全。
• 搜索支持切换城市，也可以组合酒厂和风格，查找本城在售酒款。
• 「我的 TAP」支持按月回看，并可单独修改一款酒在某家门店的记录日期。

### English localization (if enabled)

| Field | Copy |
|---|---|
| Name | No Menu |
| Subtitle | Find craft beer on tap |
| Promotional text | See what just went on tap at local bars, search by brewery and style, and revisit the beers you tried each month. |
| Keywords | taplist,brewery,taproom,draft,beer menu,lager,stout,IPA,beer diary,tasting,bar finder |

**Description**

Find out where a beer is pouring before you head out. No Menu brings together public tap lists from participating bars in your selected city.

Browse a bar’s menu for breweries, styles, ABV and prices shared by the venue. Open the new arrivals list to see the last 14 days of taps, grouped by date and bar.

Search for a beer, brewery, style or bar. Combine a brewery and style to find matching beers on tap in your city.

Mark a beer as tried to keep a private record of where you had it. Browse your history by month or correct the date for an individual venue visit.

Availability and prices are subject to change. For people of legal drinking age in their location.

**What’s New**

• Browse new arrivals by day and bar, with each bar’s beers listed together.
• Switch cities in Search and combine a brewery and style to find local pours.
• Browse My TAPs by month and edit the date you tried a beer at a particular bar.

### App Review Notes

No Menu is a directory of public craft beer menus with a private tasting history. Public browsing is available without signing in. The app does not sell or deliver alcohol.

1. Select Shanghai. On the Tonight tab, open the full new arrivals list and select Latest. Beers are grouped by local calendar date and bar. Scroll to load the next page.
2. Open Search and enter IPA to see beers available in the selected city. Tap a result to explore it.
3. Open a beer from a bar’s menu and tap 喝过 to record it. Open 我的 → 我的 TAP, select that beer, then tap 修改日期 beside the venue. Save an earlier date and check the corresponding month in your history.

### 其他字段与提交操作

- 主语言简体中文。沿用分类 Food & Drink / 美食佳饮、免费、无 App 内购买。支持 URL 为 https://nomenuapp.com/support ，营销 URL 为 https://nomenuapp.com/ ，隐私政策 URL 为 https://nomenuapp.com/privacy 。
- 公开浏览无需审核账号。请用全新安装走完上述私人记录步骤，若候选构建要求认证，请在审核信息中提供可用的测试方式。填写当前可联系的真实审核联系人、电话和邮箱。版权使用 ASC 现有的实际权利人。
- 年龄分级复核持续展示酒类的频率；位置共享、约会按 Taplist 自身功能作答。「附近」使用设备位置计算门店距离。中国大陆分发的安全评估及 AIGC 声明在本 App 的「App 合规」页逐项确认。隐私申报需核对本版的搜索、互动分析和用户标识关联方式。iOS 配置声明 ITSAppUsesNonExemptEncryption=false。
- 提审前确认开发者协议已生效，用新构建在 TestFlight 验证首装、搜索、上新跨页及改日期保存后重开。生产 Feed 分组已上线。2026-11-30 产品负责人已确认 TestFlight 测试通过。
- 在 taplist-mobile 目录执行 `eas build --platform ios --profile production`。验收后若该构建尚未上传，使用 `eas submit --platform ios --profile production --id <EAS_BUILD_ID>` 上传。TestFlight 验收需要先上传；已上传的同一构建直接在 ASC 版本页选择并送审。

## 2026-11-30 商店素材记录

[Taplist 截图工具](../tools/app-store-screenshots.html)已内置七张简体中文真机图，顺序为门店酒单、全部上新、组合搜索、酒厂详情、今晚、月度 TAP 报告、TAP 记录。默认导出 1206 × 2622 PNG。

已另行生成[产品页标题横幅](../output/asc-1.4.0/header.png)（3840 × 1646）和[搜索结果素材](../output/asc-1.4.0/search.png)（3840 × 2560）。本地已核对尺寸，ASC 本次实际选用的素材以后台为准。
