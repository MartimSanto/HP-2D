extends Node2D

var personagem1
var ZoomFixo = 0.35
var golos_equipe1: int = 0
var golos_equipe2: int = 0
var tempo_restante = 120
var fim_mostrado = true
var _pending_goals := []

@onready var pos_bola: Marker2D = $pos_bola
@onready var pos_jogador_1: Marker2D = $pos_jogador1
@onready var camera_2d: Camera2D = $Camera2D
@onready var label_esquerda: Label = $placar_UI/HBoxContainer/Label_Esquerda
@onready var label_direita: Label = $placar_UI/HBoxContainer/Label_Direita
@onready var label_tempo: Label = $placar_UI/HBoxContainer/Label_Tempo

const bola_scene = preload("res://bola/bola.tscn")
const jogador1_scene = preload("res://jogador_1/jogador_1.tscn")


func _ready() -> void:
	começar_jogo()

func voltar_ao_menu():
	get_tree().change_scene_to_file("res://Menus/menu.tscn")

func _process(delta: float) -> void:
	if personagem1:
		camera_2d.position = personagem1.global_position
		camera_2d.zoom = Vector2(ZoomFixo, ZoomFixo)

	if not fim_mostrado:
		tempo_restante = 0
		label_tempo.text = "00:00"
		fim_mostrado = true
		mostrar_fim_de_jogo()

	# Processar golos pendentes na fase de _process (idle), evitando alterações diretas durante callbacks de física
	if _pending_goals.size() > 0:
		while _pending_goals.size() > 0:
			var pair = _pending_goals.pop_front()
			if pair and pair.size() == 2:
				var area = pair[0]
				var side = pair[1]
				_deferred_handle_goal(area, side)

func começar_jogo():
	resetar_jogador1()
	resetar_bola()
	camera_2d.position = personagem1.global_position
	camera_2d.zoom = Vector2(ZoomFixo, ZoomFixo)

	$CanvasLayer/Label.visible = true
	get_tree().paused = true
	$CanvasLayer/Label.text = "3"
	await get_tree().create_timer(1).timeout
	$CanvasLayer/Label.text = "2"
	await get_tree().create_timer(1).timeout
	$CanvasLayer/Label.text = "1"
	await get_tree().create_timer(1).timeout
	$CanvasLayer/Label.hide()
	get_tree().paused = false
	$Apito.play(1)

func mostrar_fim_de_jogo():
	if golos_equipe1 > golos_equipe2:
		get_tree().change_scene_to_file("res://fim_equipa_casa.tscn")
	elif golos_equipe2 > golos_equipe1:
		get_tree().change_scene_to_file("res://fim_equipa_fora.tscn")
	else:
		get_tree().change_scene_to_file("res://fim_empate.tscn")

func mostrar_golo1():
	var tween = create_tween()
	$golo2.scale = Vector2(0, 0)
	$golo2.modulate = "00000000"
	tween.set_parallel(true)
	tween.tween_property($golo2, "scale", Vector2(1, 1), 0.4)
	tween.tween_property($golo2, "modulate", Color("ffffff"), 0.4)
	await get_tree().create_timer(2.0).timeout
	var tween2 = create_tween()
	tween2.tween_property($golo2, "scale", Vector2(0, 0), 0.4)
	tween2.tween_property($golo2, "modulate", Color("00000000"), 0.4)

func mostrar_golo2():
	var tween = create_tween()
	$golo1.scale = Vector2(0, 0)
	$golo1.modulate = "00000000"
	tween.set_parallel(true)
	tween.tween_property($golo1, "scale", Vector2(1, 1), 0.4)
	tween.tween_property($golo1, "modulate", Color("ffffff"), 0.4)
	await get_tree().create_timer(2.0).timeout
	var tween2 = create_tween()
	tween2.tween_property($golo1, "scale", Vector2(0, 0), 0.4)
	tween2.tween_property($golo1, "modulate", Color("00000000"), 0.4)

func _on_baliza_esquerda_area_entered(area: Area2D) -> void:
	if area.is_in_group("bola"):
		call_deferred("_deferred_handle_goal", area, "left")

func _on_baliza_direita_area_entered(area: Area2D) -> void:
	if area.is_in_group("bola"):
		call_deferred("_deferred_handle_goal", area, "right")


func _deferred_handle_goal(area: Area2D, side: String) -> void:
	if not is_instance_valid(area):
		return
	area.queue_free()
	if side == "left":
		golos_equipe2 += 1
		atualizar_placar()
		# Adiar alterações da árvore (reset) para evitar mudar shapes durante flush
		call_deferred("_finalize_goal_reset", side)
		mostrar_golo1()
	else:
		golos_equipe1 += 1
		atualizar_placar()
		# Adiar alterações da árvore (reset) para evitar mudar shapes durante flush
		call_deferred("_finalize_goal_reset", side)
		mostrar_golo2()

	$golo.play()

	if OS.has_feature("web"):
		# Debug: registar no output do Godot qual slot vamos notificar
		print("[DEBUG] deferred_handle_goal -> notifying JS, side=", side)
		if side == "left":
			JavaScriptBridge.eval("if (window.onGoalScored) window.onGoalScored('player2'); else console.error('❌ window.onGoalScored não encontrado!');")
		else:
			JavaScriptBridge.eval("if (window.onGoalScored) window.onGoalScored('player1'); else console.error('❌ window.onGoalScored não encontrado!');")


func _finalize_goal_reset(side: String) -> void:
	print("[TRACE] _finalize_goal_reset called, side=", side)
	if side == "left":
		resetar_jogador1()
		resetar_bola()
	else:
		resetar_jogador1()
		resetar_bola()

func atualizar_placar():
	label_esquerda.text = str(golos_equipe1)
	label_direita.text = str(golos_equipe2)

func resetar_bola():
	await get_tree().create_timer(0.5).timeout
	var instancia_bola = bola_scene.instantiate()
	instancia_bola.position = pos_bola.position
	add_child(instancia_bola)
	instancia_bola.add_to_group("bola")

func resetar_jogador1():
	if is_instance_valid(personagem1):
		personagem1.queue_free()
	var instancia_jogador1 = jogador1_scene.instantiate()
	instancia_jogador1.position = pos_jogador_1.position
	personagem1 = instancia_jogador1
	add_child(instancia_jogador1)

func atualizar_tempo():
	var tempo_int = int(tempo_restante)
	var minutos = tempo_int / 60
	var segundos = tempo_int % 60
	label_tempo.text = "%02d:%02d" % [minutos, segundos]

func _on_timer_timeout() -> void:
	if tempo_restante > 0:
		tempo_restante -= 1
		atualizar_tempo()
	else:
		fim_mostrado = false
