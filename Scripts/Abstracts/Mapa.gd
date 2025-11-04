extends Node2D
class_name Mapa



@export var tempo_restante = 120
var elapsed : float


var golos_equipe1: int = 0
var golos_equipe2: int = 0
var is_game_ended : bool = false


@warning_ignore("unused_signal")
signal game_ended()
@warning_ignore("unused_signal")
signal game_started()
@warning_ignore("unused_signal")
signal scored(side)
