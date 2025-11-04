extends Control

func _on_Jogar_pressed() -> void:
	get_tree().change_scene_to_file("res://Menus/modos_de_jogo.tscn")


func _on_opcoes_2_pressed() -> void:
	get_tree().change_scene_to_file("res://Menus/opcoes.tscn")


func _on_sair_3_pressed() -> void:
	get_tree().quit()
