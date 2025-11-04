extends CharacterBody2D

@export var jogador: NodePath
@export var velocidade: float = 100.0
@export var distancia_minima: float = 20.0

func _physics_process(delta):
	if jogador:
		var target = get_node(jogador).global_position
		var distancia = global_position.distance_to(target)

		if distancia > distancia_minima:
			var direcao = (target - global_position).normalized()
			velocity = direcao * velocidade
			move_and_slide()
		else:
			velocity = Vector2.ZERO
