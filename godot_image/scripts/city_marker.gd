class_name CityMarker
extends Area2D

## 鼠标左键点击城池时发出（由 Main 做单选）
signal city_clicked(marker: CityMarker)

enum Kind { BIG, MIDDLE, SMALL, TINY }

## 从 JSON 数字 0–3 或英文名字符串解析类型；无法识别时退回 SMALL。
static func parse_kind(value: Variant) -> Kind:
	match typeof(value):
		TYPE_INT, TYPE_FLOAT:
			var i: int = clampi(int(value), 0, int(Kind.TINY))
			return i as Kind
		TYPE_STRING:
			match String(value).strip_edges().to_upper():
				"BIG", "0":
					return Kind.BIG
				"MIDDLE", "1":
					return Kind.MIDDLE
				"SMALL", "2":
					return Kind.SMALL
				"TINY", "3":
					return Kind.TINY
				_:
					return Kind.SMALL
		_:
			return Kind.SMALL


const _KIND_TEXTURES: Dictionary = {
	Kind.BIG: preload("res://big_city.png"),
	Kind.MIDDLE: preload("res://middle_city.png"),
	Kind.SMALL: preload("res://small_city.png"),
	Kind.TINY: preload("res://tiny_city.png"),
}

## 在屏幕上显示的像素尺寸（贴图会按宽高分别缩放填满该矩形，可能略变形）
const _KIND_DISPLAY_SIZE: Dictionary = {
	Kind.BIG: Vector2i(48, 48),
	Kind.MIDDLE: Vector2i(32, 32),
	Kind.SMALL: Vector2i(16, 16),
	Kind.TINY: Vector2i(12, 12), ## 未指定，比小城更小一档便于区分
}

## 圆形碰撞半径，约为显示尺寸一半，便于点击
const _KIND_HIT_RADIUS: Dictionary = {
	Kind.BIG: 24.0,
	Kind.MIDDLE: 16.0,
	Kind.SMALL: 8.0,
	Kind.TINY: 6.0,
}

const _BG_KEY_SHADER: Shader = preload("res://shaders/city_background_key.gdshader")

## 当前素材为不透明 PNG，可用「接近某颜色则透明」快速去底；若抠到建筑请调颜色/阈值或改用带 Alpha 的贴图。
@export_group("Background removal", "bg_")
@export var bg_remove_by_color: bool = false:
	set(value):
		bg_remove_by_color = value
		if is_node_ready():
			_update_background_material()
## 背景主色（你的 big_city 边缘约 sRGB 250,245,226）
@export var bg_key_color: Color = Color(0.98, 0.96, 0.886, 1.0):
	set(value):
		bg_key_color = value
		if is_node_ready():
			_update_background_material()
@export_range(0.0, 0.6, 0.001) var bg_cutoff: float = 0.12:
	set(value):
		bg_cutoff = value
		if is_node_ready():
			_update_background_material()
@export_range(0.0, 0.3, 0.001) var bg_feather: float = 0.06:
	set(value):
		bg_feather = value
		if is_node_ready():
			_update_background_material()

@export var kind: Kind = Kind.SMALL:
	set(value):
		kind = value
		if is_node_ready():
			_apply_kind()

var _hovered: bool = false
var _selected: bool = false
## 由贴图尺寸与 _KIND_DISPLAY_SIZE 算出的基础缩放（不含悬停/选中放大）
var _base_sprite_scale: Vector2 = Vector2.ONE
## 城池名称，显示在图标下方（由 cities.json 的 name 传入；空则用 id）
var city_display_name: String = ""

@onready var _sprite: Sprite2D = $Sprite2D
@onready var _collision: CollisionShape2D = $CollisionShape2D
@onready var _name_label: Label = $NameLabel

const _NAME_GAP_PX := 2.0


func _ready() -> void:
	collision_layer = 1
	collision_mask = 0
	input_pickable = true
	monitoring = true
	monitorable = true
	_apply_kind()
	_update_background_material()
	mouse_entered.connect(_on_mouse_entered)
	mouse_exited.connect(_on_mouse_exited)
	input_event.connect(_on_input_event)


func set_selected(on: bool) -> void:
	_selected = on
	_update_visual()


func is_selected() -> bool:
	return _selected


func _apply_kind() -> void:
	_sprite.texture = _KIND_TEXTURES[kind]
	var ts: Vector2 = _sprite.texture.get_size()
	var target: Vector2i = _KIND_DISPLAY_SIZE[kind] as Vector2i
	if ts.x > 0.0 and ts.y > 0.0:
		_base_sprite_scale = Vector2(float(target.x) / ts.x, float(target.y) / ts.y)
	else:
		_base_sprite_scale = Vector2.ONE
	var circle := _collision.shape as CircleShape2D
	if circle:
		circle.radius = _KIND_HIT_RADIUS[kind]
	_update_visual()


func _refresh_name_label() -> void:
	if _name_label == null:
		return
	var text := city_display_name.strip_edges()
	if text.is_empty():
		_name_label.visible = false
		return
	_name_label.visible = true
	_name_label.text = text
	var ms: Vector2 = _name_label.get_minimum_size()
	if ms.x < 1.0 or ms.y < 1.0:
		ms = Vector2(80.0, 18.0)
	_name_label.size = ms
	var ts: Vector2 = _sprite.texture.get_size()
	var scaled_h: float = ts.y * absf(_sprite.scale.y)
	var y: float = scaled_h * 0.5 + _NAME_GAP_PX
	_name_label.position = Vector2(-ms.x * 0.5, y)


func _update_background_material() -> void:
	if not bg_remove_by_color:
		_sprite.material = null
		return
	var mat := ShaderMaterial.new()
	mat.shader = _BG_KEY_SHADER
	mat.set_shader_parameter("key_color", bg_key_color)
	mat.set_shader_parameter("cutoff", bg_cutoff)
	mat.set_shader_parameter("feather", bg_feather)
	_sprite.material = mat


func _on_mouse_entered() -> void:
	_hovered = true
	_update_visual()


func _on_mouse_exited() -> void:
	_hovered = false
	_update_visual()


func _on_input_event(_viewport: Node, event: InputEvent, _shape_idx: int) -> void:
	if event is InputEventMouseButton:
		var mb := event as InputEventMouseButton
		if mb.pressed and mb.button_index == MOUSE_BUTTON_LEFT:
			city_clicked.emit(self)
			get_viewport().set_input_as_handled()


func _update_visual() -> void:
	var hover_mul := 1.12 if _selected else (1.06 if _hovered else 1.0)
	if _selected:
		_sprite.modulate = Color(1.28, 1.22, 0.55)
	elif _hovered:
		_sprite.modulate = Color(1.15, 1.12, 0.88)
	else:
		_sprite.modulate = Color.WHITE
	_sprite.scale = _base_sprite_scale * hover_mul
	if _name_label:
		if _selected:
			_name_label.modulate = Color(1.2, 1.12, 0.75)
		elif _hovered:
			_name_label.modulate = Color(1.1, 1.06, 0.92)
		else:
			_name_label.modulate = Color(0.95, 0.9, 0.78)
	_refresh_name_label()
