# 场景 1：不同入口保留一致的沉浸终端与系统信息
ID: SC-CLIENT-CHROME-STATUS-BAR
Profile: draft
Gate: required
Given 用户在 iOS 或 Android 懒猫客户端使用 LightOS，系统或客户端处于浅色模式，WebShell 使用深色主题
When 用户直接打开 WebShell，或从管理页进入 WebShell
Then WebShell 隐藏宿主导航和关闭按钮，系统时间与电量仍可见，入口切换不导致全屏配置互相覆盖
When 用户切换深浅终端主题、将客户端切到后台后恢复，或在系统和客户端为深色时打开浅色终端
Then 时间、电量和信号图标始终清晰可辨，支持图标样式切换的客户端在深色背景上显示白色图标，在浅色背景上显示黑色图标
And 状态栏背景随终端主题变化，只有客户端无法切换图标且对比度不足时才在顶部安全区增加衬底，页面顶部布局和底部背景不变
When 用户返回管理页
Then 管理页恢复原有的状态栏样式，系统和客户端的主题设置保持不变

# 场景 2：Android 系统状态栏不造成重复留白
ID: SC-CLIENT-CHROME-ANDROID-INSET
Profile: draft
Gate: required
Given 用户在 Android 懒猫客户端使用 LightOS
When 用户直接打开 WebShell、从管理页进入或返回管理页
Then 系统时间与电量保持可见，页面顶部不重复预留状态栏高度，工具栏内容紧接正常页面间距显示
And iOS 的系统时间、电量保持可见，底部区域与页面背景一致，不出现额外异色带
