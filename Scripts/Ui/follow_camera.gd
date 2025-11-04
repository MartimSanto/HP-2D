extends Camera2D

@export var ZoomMaximo=0.45
@export var ZoomMinimo=0.25
@export var MultiplicadorDeDistancia=0.00005

func _process(delta: float) -> void:
	cam_movement_handler()

func cam_movement_handler():
	if !MatchManager.players_working():
		return
	var PontoCentral = (MatchManager.current_player_1.global_position + MatchManager.current_player_2.global_position) / 2
	global_position = PontoCentral
	var distancia = MatchManager.current_player_1.global_position.distance_to(MatchManager.current_player_2.global_position)
	var target_zoom = clamp(ZoomMaximo-(distancia * MultiplicadorDeDistancia), ZoomMinimo, ZoomMaximo)
	zoom = Vector2(target_zoom,target_zoom)
