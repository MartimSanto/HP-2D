extends Node2D


var velocidade: float = 100.0
var direcao: int = 1


var limite_superior: float = 202.5
var limite_inferior: float = 405.0


func _process(delta):
	position.y += velocidade * direcao * delta


	if position.y >= limite_inferior:
		direcao = -1
	elif position.y <= limite_superior:
		direcao = 1
