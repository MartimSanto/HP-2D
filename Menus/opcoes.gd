extends Control



func _on_controles_pressed() -> void:
	get_tree().change_scene_to_file("res://controles.tscn")



func _on_som_pressed() -> void:
	print("som")



func _on_voltar_pressed() -> void:
	get_tree().change_scene_to_file("res://Menus/menu.tscn")
