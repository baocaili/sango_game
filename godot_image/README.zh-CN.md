# 古代地图城池（Godot 4）

在 `map_2.png` 上摆放 `big_city` / `middle_city` / `small_city` / `tiny_city` 四类城池；鼠标悬停与左键选中时会高亮（变色 + 轻微放大）。点击地图空白处取消选中。

## 用你本机的 Godot 打开

```text
"C:\work\2026\personal\Godot_v4.6.2-stable_mono_win64\Godot_v4.6.2-stable_mono_win64.exe" --path "c:\work\2026\sim\godot_image"
```

或在 Godot 项目管理器里「导入」本文件夹。

## 城市图片背景（去底）

你的 `*_city.png` 目前是**整张不透明**（没有 Alpha），背景颜色画在像素里。有两种常见做法：

### 做法 A：在 Godot 里按颜色抠底（已接好，适合底色单一）

1. 打开 **`scenes/city_marker.tscn`**，选中根节点 **CityMarker**。  
2. 在检查器 **Background removal** 分组里：  
   - **`Bg Remove By Color`**：开启后会把**接近「背景色」**的像素变透明（默认已在场景里勾选）。  
   - **`Bg Key Color`**：要抹掉的颜色；默认按 `big_city` 边缘米色（约 250,245,226）设过，四种城若底色不同可微调或用取色器在贴图里点背景。  
   - **`Bg Cutoff`**：越大抠得越「狠」，容易误伤建筑；越小越保守。  
   - **`Bg Feather`**：边缘柔和程度。  

着色器文件：`shaders/city_background_key.gdshader`。若城墙、屋顶和背景色太接近，会出现「抠穿」，此时应**关** `Bg Remove By Color`，改用做法 B。

### 做法 B：在图像软件里导出带透明通道（质量最好）

用 Photoshop / GIMP / Krita / Photopea 等：**魔棒 / 选区选中背景 → 删除 → 导出 PNG（保留透明/Alpha）**。替换 `res://` 下对应贴图后，在 **CityMarker** 上**关闭** `Bg Remove By Color`，避免重复处理。

Godot 里选中 PNG → **导入**面板确认未强制成「无透明」；替换文件后必要时点 **重新导入**。

## 如何调整约 20 个城池的位置与类型（推荐）

城池由 **`data/cities.json`** 在运行时生成，改 JSON 后运行即可，无需在场景里手动摆 20 个实例。

1. 用编辑器打开 `data/cities.json`。
2. 数组里每一项是一条城池，字段说明：
   - **`x` / `y`**：相对**地图中心**的像素坐标（与原先在 `Cities` 下拖动的 `Position` 一致）。地图约 1078×606，坐标大致在 **x: ±530、y: ±300** 内较安全。
   - **`kind`**：城池类型，可用英文 **`"BIG"` / `"MIDDLE"` / `"SMALL"` / `"TINY"`**，或数字 **`0` / `1` / `2` / `3`**（与枚举顺序一致）。
   - **`name`**（可选但推荐）：显示在城池图标下方的名称；不写或空字符串时，会用 **`id`**（下划线换成空格）作为显示名。
   - **`id`**（可选）：场景树里的节点名，便于辨认；不写则自动 `city_0`、`city_1`…

3. 复制一条 `{ ... }` 改 `x`、`y`、`kind` 即可增加城池；删条目即减少。

4. 若要用别的布局文件：选中场景根节点 **Main**，在检查器里改 **City Layout Json** 指向你的 JSON 路径。

## 地图铺满屏幕、城池跟着缩放

`Main` 会根据窗口大小缩放整个 **`MapRoot`**（里面的 `Map` 与 `Cities` 一起变），因此城池会随地图等比放大/缩小。

在检查器里选 **Main**，调整 **Map Fit Mode**：

| 模式 | 效果 |
|------|------|
| **COVER**（默认） | 等比放大直到**铺满**视口，多出来的地图会被裁掉（常见全屏地图）。 |
| **CONTAIN** | 等比缩放使**整张地图都可见**，视口可能上下或左右留空（黑边）。 |
| **STRETCH** | 横向、纵向各自拉满视口，**可能变形**。 |

窗口大小变化时会自动重算（已连接 `size_changed`）；首帧会再延迟算一次，避免刚启动时视口尺寸未就绪。

**场景注意**：`MapRoot` 下的 **`Map`（Sprite2D）** 请保持 **`centered = true`、Position 为 (0,0)**。若在 2D 视图里拖动过地图贴图，会出现整体**不居中**、缩放中心不对。需要「铺满」时请把 **Main → Map Fit Mode** 设为 **COVER**（**CONTAIN** 会故意留黑边以显示整张地图）。

## 如何得到「地图上某一点」的坐标（与 cities.json 一致）

约定：**地图纹理中心为原点 (0,0)**，X 向右、Y 向下，单位为纹理像素；`cities.json` 里的 `x`、`y` 就是这个坐标系，**与当前屏幕缩放无关**。

### 编辑态（不运行游戏）

打开 `scenes/main.tscn` 时，**`Cities` 在编辑时是空的**（城池只在运行后由 JSON 生成），因此你能直接看到整张地图，**不会被城贴图挡住**。

1. 在场景树里选中 **`MapRoot`**（与 `Map`、`Cities` 同级的那一层）。  
2. 右键 **添加子节点** → **`Marker2D`**（或任意 `Node2D`）。  
3. 在 **2D** 视图里把这个标记拖到地图上要测的点。  
4. 在检查器里看该节点的 **Position (x, y)**：这就是 `cities.json` 里要填的坐标（相对地图中心）。  
5. 记下数后删掉标记即可。

### 运行游戏后（城会盖住地图时）

- **F8 / F9**：把鼠标**移到**目标位置上（**不必点地图**，也不用点在空白处），按键后 **输出** 面板会打印坐标。  
- **F7**：**切换**「临时隐藏所有城池 / 恢复显示」，方便肉眼看地图；隐藏后同样用 F8/F9 取数。  
- **鼠标中键**点在画面上：也会打印（若在编辑器内嵌窗口里中键无效，请用 F8/F9 或独立窗口运行）。

勾选 **Debug Log Map Coords On Middle Click** 会打开中键与 F8/F9 的打印逻辑；**F7 隐藏城池不依赖该勾选**。

把打印或标记里得到的 `x`、`y` 抄进 `cities.json` 即可。

### 代码里取坐标

任意脚本里拿到 `Main` 引用后：

```gdscript
var p: Vector2 = main_node.map_point_from_global(get_global_mouse_position())
```

`global_pos` 与 `InputEventMouse.global_position` / `get_global_mouse_position()` 同一套全局坐标即可。

## 在编辑器里单独调试某一个城（可选）

运行时节点由 JSON 生成。若仍想在场景里手动加一个城做测试，可在 **`_spawn_cities_from_json()` 执行之后**再往 `Cities` 里加实例；当前流程以 JSON 为准，一般直接改 JSON 即可。

## 实现说明

- **地图**：`MapRoot/Map` 使用 `map_2.png`，`centered = true`；脚本把 `MapRoot` 放在视口中心并按模式设置 `scale`。
- **城池**：`main.gd` 读取 JSON 后实例化 `scenes/city_marker.tscn`，设置 `position` 与 `kind` 并连接点击信号。显示尺寸在 `city_marker.gd` 的 `_KIND_DISPLAY_SIZE`：大 48×48、中 32×32、小 16×16、微 12×12（可按需改）。
- **类型解析**：`CityMarker.parse_kind()` 支持字符串与数字。
- **交互**：`CityMarker` 用 `mouse_entered` / `mouse_exited` 做悬停高亮；左键点击发信号给 `main.gd` 做单选；`get_viewport().set_input_as_handled()` 避免同一次点击又触发空白处取消选中。

## 资源文件

| 文件 | 说明 |
|------|------|
| `map_2.png` | 古代地图（原「地图_2」已重命名为 ASCII 文件名） |
| `big_city.png` 等 | 四类城池贴图 |
| `data/cities.json` | 城池列表：坐标 + 类型（约 20 条示例） |
