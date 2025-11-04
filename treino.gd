extends Mapa

@onready var pos_bola: Marker2D = $pos_bola
@onready var pos_jogador_1: Marker2D = $pos_jogador1
@onready var pos_jogador_2: Marker2D = $pos_jogador2
@onready var label_esquerda: Label = $placar_UI/HBoxContainer/Label_Esquerda
@onready var label_direita: Label = $placar_UI/HBoxContainer/Label_Direita
@onready var label_tempo: Label = $placar_UI/HBoxContainer/Label_Tempo
@onready var Start_Timer_Label: Label = $CanvasLayer/Label
@onready var golo: AudioStreamPlayer = $golo
@onready var apito: AudioStreamPlayer = $Apito
@onready var golo_label: Label = $GoloLabel

var _auth_overlay: CanvasLayer = null

const bola_scene = preload("res://bola/bola.tscn")
const jogador1_scene = preload("res://jogador_1/jogador_1.tscn")
const jogador2_scene = preload("res://jogador_2/jogador_2.tscn")


func _ready() -> void:
	MatchManager.current_game=self
	# Em builds web: bloqueia o jogo até ambos os jogadores estarem autenticados
	if OS.has_feature("web"):
		# Tenta abrir o modal de login na página (se disponível)
		JavaScriptBridge.eval("if (window.areBothPlayersAuthenticated && window.areBothPlayersAuthenticated()) { /* ok */ } else { if (window.openAuthModal) openAuthModal(); }")
		# Mostra overlay que congela a UI e pede login
		show_auth_overlay()
	else:
		começar_jogo()


func voltar_ao_menu():
	get_tree().change_scene_to_file("res://Menus/menu.tscn")


func game_time_timer_process(delta):
	if is_game_ended:
		return
	elapsed+=delta
	atualizar_tempo()
	if elapsed>=tempo_restante:
		jogo_acabou()
		elapsed=tempo_restante


@warning_ignore("unused_parameter")
func _process(delta: float) -> void:
	game_time_timer_process(delta)



func começar_jogo():
	game_started.emit()
	reset()
	Start_Timer_Label.visible=true
	get_tree().paused=true
	Start_Timer_Label.text="3"
	await get_tree().create_timer(1).timeout
	Start_Timer_Label.text="2"
	await get_tree().create_timer(1).timeout
	Start_Timer_Label.text="1"
	await get_tree().create_timer(1).timeout
	Start_Timer_Label.hide()
	get_tree().paused=false
	apito.play(1)
	# Se chegámos aqui depois de autenticação, remove overlay caso exista
	if is_instance_valid(_auth_overlay):
		_auth_overlay.queue_free()
		_auth_overlay = null


func show_auth_overlay() -> void:
	# Se já existe, não recriar
	if is_instance_valid(_auth_overlay):
		return
	# Pausa a árvore para congelar o jogo
	get_tree().paused = true

	var layer = CanvasLayer.new()
	_auth_overlay = layer
	add_child(layer)

	# Backdrop semitransparente que bloqueia clicks
	var backdrop = ColorRect.new()
	backdrop.color = Color(0,0,0,0.6)
	backdrop.anchor_left = 0
	backdrop.anchor_top = 0
	backdrop.anchor_right = 1
	backdrop.anchor_bottom = 1
	backdrop.mouse_filter = Control.MOUSE_FILTER_STOP
	layer.add_child(backdrop)

	# Mensagem central
	var msg = Label.new()
	msg.text = "Tem de iniciar sessão para jogar.\nAmbos os jogadores têm de estar autenticados."

	msg.custom_minimum_size = Vector2(420,120)
	var vp = get_viewport().get_visible_rect().size
	msg.rect_position = vp/2 - msg.custom_minimum_size/2 - Vector2(0,40)
	msg.mouse_filter = Control.MOUSE_FILTER_IGNORE
	layer.add_child(msg)

	# Botão para verificar/continuar — se já houver autenticação, o JS recarrega a página
	var btn = Button.new()
	btn.text = "Verificar e Continuar"
	btn.rect_position = msg.rect_position + Vector2((msg.custom_minimum_size.x - 200)/2, 100)
	btn.custom_minimum_size = Vector2(200,36)
	btn.connect("pressed", Callable(self, "_on_verificar_pressed"))
	layer.add_child(btn)

	# Também permite abrir o modal de login ao clicar no backdrop (abre o modal na página)
	backdrop.connect("gui_input", Callable(self, "_on_backdrop_input"))


func _on_backdrop_input(event: InputEvent) -> void:
	if event is InputEventMouseButton and event.pressed:
		# Reabre modal de login na página
		JavaScriptBridge.eval("if (window.openAuthModal) openAuthModal();")


func _on_verificar_pressed() -> void:
	# Pede ao JS para recarregar a página se ambos os jogadores estiverem autenticados;
	# caso contrário, reabre o modal de login.
	JavaScriptBridge.eval("if (window.areBothPlayersAuthenticated && window.areBothPlayersAuthenticated()) { window.location.reload(); } else { if (window.openAuthModal) openAuthModal(); }")

func jogo_acabou():
	game_ended.emit()
	is_game_ended = true
	label_tempo.text= "00:00"

func mostrar_golo(side):
	var color : Color
	match side:
		"right":color=Color.BLUE
		"left":color=Color.RED
	var tween = create_tween()
	golo_label.scale=Vector2(0,0)
	golo_label.modulate="00000000"
	tween.set_parallel(true)
	tween.tween_property(golo_label,"scale",Vector2(1,1),0.4)
	tween.tween_property(golo_label,"modulate",color,0.4)
	await get_tree().create_timer(2.0).timeout 
	var tween2 = create_tween()
	tween2.tween_property(golo_label,"scale",Vector2(0,0),0.4)
	tween2.tween_property(golo_label,"modulate",Color("00000000"),0.4)

func _deferred_handle_goal(area: Area2D, side: String) -> void:
	# Executado deferred para evitar modificar monitoramento/collision state durante "flushing queries"
	if not is_instance_valid(area) or not area.is_in_group("bola"):
		return
	# Remover a bola de forma segura
	area.queue_free()
	match side:
		"left":golos_equipe2+=1
		"right":golos_equipe1+=1
	atualizar_placar()
	mostrar_golo(side)
	golo.play()
	reset()
	print("[TRACE] _finalize_goal_reset called, side=", side)
	# Notificar JavaScript sobre o golo marcado (passa slot correto)
	if OS.has_feature("web"):
		# Debug: registar no output do Godot qual slot vamos notificar
		print("[DEBUG] deferred_handle_goal -> notifying JS, side=", side)
		if side == "left":
			JavaScriptBridge.eval("if (window.onGoalScored) window.onGoalScored('player2'); else console.error('❌ window.onGoalScored não encontrado!');")
		else:
			JavaScriptBridge.eval("if (window.onGoalScored) window.onGoalScored('player1'); else console.error('❌ window.onGoalScored não encontrado!');")

func reset():
	resetar_jogador1()
	resetar_jogador2()
	resetar_bola()

func atualizar_placar():
	print("Atualizando placar!")
	label_esquerda.text = str(golos_equipe1)
	print(label_esquerda.text)
	label_direita.text = str(golos_equipe2)

func resetar_bola():
	var instancia_bola = bola_scene.instantiate()
	MatchManager.current_bola=instancia_bola
	instancia_bola.position = pos_bola.position
	add_child(instancia_bola)
	instancia_bola.add_to_group("bola") 

func resetar_jogador1():  
	if is_instance_valid(MatchManager.current_player_1):
		MatchManager.current_player_1.queue_free()
	var instancia_jogador1 : Personagem = jogador1_scene.instantiate()
	MatchManager.set_deferred("current_player_1",instancia_jogador1)
	if MatchManager.player_1_data:
		instancia_jogador1.setup(MatchManager.player_1_data)
	instancia_jogador1.position = pos_jogador_1.position
	add_child(instancia_jogador1)

func resetar_jogador2():
	if is_instance_valid(MatchManager.current_player_2):
		MatchManager.current_player_2.queue_free()
	var instancia_jogador2 = jogador2_scene.instantiate()
	MatchManager.set_deferred("current_player_2",instancia_jogador2)
	instancia_jogador2.position = pos_jogador_2.position
	if MatchManager.player_2_data:
		instancia_jogador2.setup(MatchManager.player_2_data)
	add_child(instancia_jogador2)

func atualizar_tempo():
	var tempo_int = int(tempo_restante-elapsed)
	@warning_ignore("integer_division")
	var minutos = tempo_int / 60
	var segundos = tempo_int % 60
	label_tempo.text = "%02d:%02d" % [minutos, segundos]
