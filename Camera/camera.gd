extends Control

@onready var sub_viewport1: SubViewport = $HBoxContainer/SubViewportContainer/SubViewport
@onready var sub_viewport2: SubViewport = $HBoxContainer/SubViewportContainer2/SubViewport


func _ready() -> void:
	var mundo = sub_viewport1.find_world_2d()
	sub_viewport2.world_2d=mundo
