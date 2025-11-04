extends Node

var current_game : Mapa
var current_player_1 : Personagem
var current_player_2 : Personagem
var current_bola : Area2D
var player_1_data : StatusData
var player_2_data : StatusData

func _process(delta: float) -> void:
	if current_player_1 and current_player_2:
		MatchManager.current_player_1.oponente=MatchManager.current_player_2
		MatchManager.current_player_2.oponente=MatchManager.current_player_1

func players_working()->bool:
	return current_player_1 and current_player_2
