extends Control
@onready var camera_2d: Camera2D = $Camera2D



func _on__jogadores_pressed() -> void:
	get_tree().change_scene_to_file("res://Scenes/UI/character_chooser.tscn")


func _on_treino_pressed() -> void:
	pass # Replace with function body.


func _on_voltar_pressed() -> void:
	get_tree().change_scene_to_file("res://Menus/menu.tscn")
