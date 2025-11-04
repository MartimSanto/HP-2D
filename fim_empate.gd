extends Control



func _on_recomecar_pressed() -> void:
	get_tree().change_scene_to_file("res://Campos/mapa_1v1.tscn")


func _on_voltar_pressed() -> void:
	get_tree().change_scene_to_file("res://Menus/menu.tscn")


func _on_sair_pressed() -> void:
	get_tree().quit()
