extends Node2D

## 地图如何对齐窗口（等比缩放 MapRoot，城池作为子节点会一起缩放）
enum MapFitMode {
	COVER, ## 铺满视口（取较大缩放），可能裁掉地图边缘
	CONTAIN, ## 整张地图都在屏幕内（取较小缩放），可能留黑边
	STRETCH, ## 非等比拉伸到刚好填满视口（可能变形）
}

## 将地图居中并缩放；城池由 data/cities.json（或 export 路径）在运行时生成
@onready var _map_root: Node2D = $MapRoot
@onready var _map_sprite: Sprite2D = $MapRoot/Map
@onready var _cities_root: Node2D = $MapRoot/Cities

## 城池布局 JSON：数组，每项 { "x": 像素, "y": 像素, "kind": "BIG"|"MIDDLE"|"SMALL"|"TINY" 或 0–3, 可选 "id": "名字" }
## 坐标与「地图纹理中心为原点」一致，与缩放无关（见 map_point_from_global）。
@export_file("*.json") var city_layout_json: String = "res://data/cities.json"
@export var city_marker_scene: PackedScene
@export var map_fit_mode: MapFitMode = MapFitMode.COVER
## 运行时：F8/F9 用「当前鼠标位置」打印坐标，无需点在地图上。F7 临时隐藏所有城池便于看地图。
@export var debug_log_map_coords_on_middle_click: bool = true

var _selected: CityMarker
var _cities_hidden_for_probe: bool = false


func _ready() -> void:
	if city_marker_scene == null:
		city_marker_scene = preload("res://scenes/city_marker.tscn")
	set_process_input(true)
	get_viewport().size_changed.connect(_update_map_layout)
	call_deferred("_update_map_layout")
	_spawn_cities_from_json()
	call_deferred("_update_map_layout")


## 与 cities.json 相同的坐标系：纹理中心为原点，X 右、Y 下，单位为纹理像素（不受当前缩放影响）。
func map_point_from_global(global_pos: Vector2) -> Vector2:
	return _map_root.to_local(global_pos)


func _log_map_coords_to_output(global_pos: Vector2) -> void:
	var p := map_point_from_global(global_pos)
	print("map coords (same as cities.json): x=%.2f y=%.2f" % [p.x, p.y])


func _input(event: InputEvent) -> void:
	if event is InputEventKey:
		var k0 := event as InputEventKey
		if k0.pressed and not k0.echo and k0.keycode == KEY_F7:
			_cities_hidden_for_probe = not _cities_hidden_for_probe
			_apply_cities_hidden_for_probe()
			if _cities_hidden_for_probe:
				print("城池已隐藏（按 F7 恢复）。鼠标移到目标点后按 F8/F9 可打印坐标，无需点击地图。")
			else:
				print("城池已重新显示。")
			get_viewport().set_input_as_handled()
			return

	if not debug_log_map_coords_on_middle_click:
		return
	if event is InputEventMouseButton:
		var mb := event as InputEventMouseButton
		if mb.pressed and mb.button_index == MOUSE_BUTTON_MIDDLE:
			_log_map_coords_to_output(mb.global_position)
			get_viewport().set_input_as_handled()
			return
	if event is InputEventKey:
		var k := event as InputEventKey
		if k.pressed and not k.echo and (k.keycode == KEY_F8 or k.keycode == KEY_F9):
			_log_map_coords_to_output(get_global_mouse_position())
			get_viewport().set_input_as_handled()


func _apply_cities_hidden_for_probe() -> void:
	if _cities_hidden_for_probe and _selected != null and is_instance_valid(_selected):
		_selected.set_selected(false)
		_selected = null
	for c in _cities_root.get_children():
		if c is CityMarker:
			c.visible = not _cities_hidden_for_probe


func _update_map_layout() -> void:
	var vr := get_viewport().get_visible_rect()
	var vp := vr.size
	# 用可见矩形中心（兼容 stretch、非 (0,0) 起点的视口）
	_map_root.position = vr.position + vp * 0.5

	var tex: Texture2D = _map_sprite.texture
	if tex == null:
		_map_root.scale = Vector2.ONE
		return

	var ts := tex.get_size()
	if ts.x <= 0.0 or ts.y <= 0.0 or vp.x <= 0.0 or vp.y <= 0.0:
		_map_root.scale = Vector2.ONE
		return

	var sx: float
	var sy: float
	match map_fit_mode:
		MapFitMode.COVER:
			var s := maxf(vp.x / ts.x, vp.y / ts.y)
			sx = s
			sy = s
		MapFitMode.CONTAIN:
			var s := minf(vp.x / ts.x, vp.y / ts.y)
			sx = s
			sy = s
		MapFitMode.STRETCH:
			sx = vp.x / ts.x
			sy = vp.y / ts.y

	_map_root.scale = Vector2(sx, sy)


func _spawn_cities_from_json() -> void:
	var old := _cities_root.get_children()
	for c in old:
		c.free()

	if city_layout_json.is_empty():
		push_warning("main.gd: city_layout_json 为空，未生成城池。")
		return

	if not FileAccess.file_exists(city_layout_json):
		push_error("找不到城池布局文件: %s" % city_layout_json)
		return

	var text := FileAccess.get_file_as_string(city_layout_json)
	var parsed: Variant = JSON.parse_string(text)
	if parsed == null:
		push_error("JSON 解析失败: %s" % city_layout_json)
		return

	var list: Array = parsed as Array
	if list == null:
		push_error("城池 JSON 根节点必须是数组 [...]，每项含 x、y、kind，可选 name（显示名）。")
		return

	var index := 0
	for item in list:
		if typeof(item) != TYPE_DICTIONARY:
			continue
		var d: Dictionary = item
		if not d.has("x") or not d.has("y"):
			push_warning("跳过缺少 x/y 的项: %s" % str(d))
			continue

		var marker: CityMarker = city_marker_scene.instantiate() as CityMarker
		if marker == null:
			push_error("city_marker_scene 不是 CityMarker 场景。")
			return

		marker.position = Vector2(float(d["x"]), float(d["y"]))
		marker.kind = CityMarker.parse_kind(d.get("kind", CityMarker.Kind.SMALL))

		var display_name := str(d.get("name", "")).strip_edges()
		if display_name.is_empty():
			display_name = str(d.get("id", "city_%d" % index)).replace("_", " ")
		marker.city_display_name = display_name

		var label := str(d.get("id", "city_%d" % index))
		marker.name = _sanitize_node_name(label)

		marker.city_clicked.connect(_on_city_clicked)
		_cities_root.add_child(marker)
		index += 1


func _sanitize_node_name(s: String) -> String:
	var out := ""
	for i in s.length():
		var ch := s[i]
		if ch == " " or ch == "/" or ch == "\\" or ch == ":":
			out += "_"
		else:
			out += ch
	return out if not out.is_empty() else "City"


func _on_city_clicked(city: CityMarker) -> void:
	if _selected != null and is_instance_valid(_selected) and _selected != city:
		_selected.set_selected(false)
	_selected = city
	city.set_selected(true)


func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventMouseButton:
		var mb := event as InputEventMouseButton
		if mb.pressed and mb.button_index == MOUSE_BUTTON_LEFT:
			if _selected != null and is_instance_valid(_selected):
				_selected.set_selected(false)
				_selected = null
