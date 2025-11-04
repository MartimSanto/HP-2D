extends Personagem
class_name Jogador1





func _process(delta: float) -> void:
	super(delta)
	animacao()


func animacao():
	if direcao != Vector2.ZERO and not stickar_animacao and not roubar_animacao:
		sprite_2d.play("mover")
	elif not stickar_animacao and not roubar_animacao:
		sprite_2d.play("parado")
