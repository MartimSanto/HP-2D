extends CharacterBody2D
class_name Personagem

var data : StatusData
var oponente : Personagem

var velocidade_base : float = 400.0
var velocidade_corrida : float = 650.0

var direcao : Vector2 = Vector2.ZERO
var direcao_anterior : Vector2 = Vector2.ZERO

var stamina : float = 100.0 : 
	set(value):
		stamina = clamp(value,0,max_stamina)
var max_stamina : float = 100.0
var stamina_drain_rate : float = 25     
var stamina_regen_time : float= 12.5    
var stamina_regen_rate : float = 0.0      
var forca_stickada_minima : float = 1
var stickar_animacao : bool = false
var roubar_animacao : bool = false
var cansado : bool = false               
var segurar_bola : bool = false
var segurar_botao : bool = false
var PodeRoubar : bool = false
var is_moving : bool = false

var pos_bola : float = 0.0
var direcao_bola : Vector2
var bola : Area2D
var forca_stickada : float = 1.0
var maxima_forca_stickada : float = 1.4

@export var sprite_2d: AnimatedSprite2D
@export var progress_bar: ProgressBar 
@export var staminabar: ProgressBar
@export var efeitos_sonoros : Dictionary[String,AudioStreamPlayer] ={
	"Bater":null
}
@export var inputs : Dictionary[String,String]={
	"up":"w",
	"down":"s",
	"left":"a",
	"right":"d",
	"charge_stickada":"g",
	"roubar_bola":"Roubar1",
}
func setup(new_data:StatusData) -> void:
	forca_stickada=new_data.forca_stickada
	maxima_forca_stickada=new_data.maxima_forca_stickada
	forca_stickada_minima=new_data.minima_forca_stickada
	forca_stickada=forca_stickada_minima
	max_stamina=new_data.max_stamina
	stamina=max_stamina
	stamina_drain_rate=new_data.stamina_drain_rate
	stamina_regen_rate=new_data.stamina_regen_rate
	stamina_regen_time=new_data.stamina_regen_time
	velocidade_base=new_data.velocidade_base
	velocidade_corrida=new_data.velocidade_corrida
	data=new_data

func _ready() -> void:
	pos_bola = position.x - 30
	stamina = max_stamina
	if staminabar:
		staminabar.min_value = 0
		staminabar.max_value = max_stamina
	if progress_bar:
		progress_bar.min_value = forca_stickada
		progress_bar.max_value= maxima_forca_stickada
func _process(_delta: float) -> void:pass

func charge_stickada(delta):
	if segurar_botao:
		forca_stickada = move_toward(forca_stickada, maxima_forca_stickada, delta / 5)

func movement_process(delta:float):
	var velocidade = velocidade_corrida if not cansado else velocidade_base
	if not is_moving or cansado :
		stamina += stamina_regen_rate * delta
		staminabar.value = stamina
	if is_moving and not cansado:
		stamina -= stamina_drain_rate * delta
		staminabar.value = stamina
	if is_moving:
		direcao_anterior = velocity
		velocity = direcao * velocidade
	else:
		velocity = Vector2.ZERO
	if stamina > 0.0:
		cansado = false 
	else:
		stamina = 0.0
		cansado = true

func _physics_process(delta: float) -> void:
	direcao = Input.get_vector(inputs["right"], inputs["left"], inputs["up"], inputs["down"])
	is_moving = direcao != Vector2.ZERO
	movement_process(delta)
	charge_stickada(delta)
	progress_bar.value = forca_stickada
	if Input.is_action_just_pressed(inputs["charge_stickada"]):
		segurar_botao = true
	elif Input.is_action_just_released(inputs["charge_stickada"]):
		stickar_bola()
		forca_stickada = 1
		segurar_botao = false
		stickar_animacao = true
		sprite_2d.play("stickar")
		await sprite_2d.animation_finished
		stickar_animacao = false

	if Input.is_action_just_pressed(inputs["roubar_bola"]) and PodeRoubar and oponente and oponente.bola:
		roubar_bola()
	if bola:
		bola.dono = self
		segurar_bola = true
		bola.global_position = Vector2(pos_bola, position.y + 67)
	else:
		segurar_bola = false
	direcao_bola = velocity
	flip()
	move_and_slide()

func roubar_bola():
	bola = MatchManager.current_bola
	oponente.bola = null
	PodeRoubar = false
	segurar_bola=true
	roubar_animacao = true
	sprite_2d.play("roubar_bola")
	await sprite_2d.animation_finished
	roubar_animacao = false



func flip():
	if direcao.x > 0:
		sprite_2d.flip_h = true
		pos_bola = position.x + 30
		progress_bar.position = Vector2(-46.3, -20)
		staminabar.position = Vector2(0,-26.5)
	elif direcao.x < 0:
		sprite_2d.flip_h = false
		pos_bola = position.x - 30
		progress_bar.position = Vector2(51, -20)
		staminabar.position = Vector2(30,-26.5)

func _pegar_bola(area: Area2D) -> void:
	if area.is_in_group("bola") and area.dono == null:
		if bola != null:
			return
		# Deferir a lógica de apanhar a bola para evitar modificar o estado de colisão durante o flush
		print("[TRACE] jogador_1 _on_area_2d_area_entered (deferring pickup)")
		call_deferred("_deferred_pickup_ball", area)

func stickar_bola():
	if segurar_bola and is_instance_valid(bola):
		segurar_bola = false
		bola.velocidade *= forca_stickada
		bola.stickada()
		bola.direcao = direcao_anterior.normalized()
		bola = null
		if efeitos_sonoros["Bater"]:
			efeitos_sonoros["Bater"].play(1)

func _deferred_pickup_ball(area: Area2D) -> void:
	if not is_instance_valid(area):
		return
	print("[TRACE] jogador_1 _deferred_pickup_ball -> picking up ball")
	
	bola = area
	bola.dono = self
	bola.velocidade = bola.velocidade_base
	segurar_bola = true
	bola.parar_lentamente = false


func _steal_area_entered(body: Node2D) -> void:
	if body is CharacterBody2D and body != self:
		PodeRoubar = true
		oponente = body
		print("[TRACE] jogador_1 _on_area_2d_body_entered -> PodeRoubar=true")

func _steal_area_exited(body: Node2D) -> void:
	if body is CharacterBody2D and body != self:
		PodeRoubar = false
		oponente = null
		print("[TRACE] jogador_1 _on_area_2d_body_exited -> PodeRoubar=false")
