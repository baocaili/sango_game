shader_type canvas_item;
render_mode blend_mix;

/// 要当成「背景」抹掉的颜色（与图里底色越接近越好）
uniform vec4 key_color : source_color = vec4(0.98, 0.96, 0.89, 1.0);
/// 颜色与 key 的距离小于约等于该值时开始变透明（0~1+，视贴图而定）
uniform float cutoff : hint_range(0.0, 0.6, 0.001) = 0.12;
/// 边缘过渡宽度，越大越柔和
uniform float feather : hint_range(0.0, 0.3, 0.001) = 0.06;

void fragment() {
	vec4 tex = texture(TEXTURE, UV);
	float d = distance(tex.rgb, key_color.rgb);
	float mask = smoothstep(cutoff, cutoff + feather, d);
	COLOR = vec4(tex.rgb, tex.a * mask);
}
