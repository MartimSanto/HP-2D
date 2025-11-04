extends CanvasLayer

func _ready() -> void:
	visible=false


func _on_voltar_jogo_pressed() -> void:
	get_tree().paused=false
	visible=false


func _on_recomecar_pressed() -> void:
	get_tree().paused=false
	visible=false
	get_tree().reload_current_scene()


func _on_voltar_inicio_pressed() -> void:
	get_tree().paused=false
	visible=false
	get_tree().change_scene_to_file("res://Menus/menu.tscn")


func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed("ui_cancel"):
		visible=true
		get_tree().paused=true



func _on_sair_pressed() -> void:
	get_tree().quit()
