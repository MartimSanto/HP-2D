extends CanvasLayer

@export var personagem1:CharacterBody2D
@export var personagem2:CharacterBody2D
@onready var progress_bar: ProgressBar = $ProgressBar


func _process(delta: float) -> void:
	progress_bar.value=personagem1.forca_stickada
