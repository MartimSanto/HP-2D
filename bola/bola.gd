extends Area2D

var parar_lentamente = false
var direcao = Vector2.ZERO
var velocidade = 8.5
var velocidade_base = 8.5
var dono
@export var data : BolaData

@onready var line_2d: Line2D = $Line2D
@onready var tempo: Timer = $tempo
@onready var tempo_stickada: Timer = $tempo_stickada

func _ready() -> void:
	if data:
		setup(data)

func setup(new_data:BolaData):
	velocidade_base=new_data.velocidade
	velocidade=velocidade_base
func _process(delta: float) -> void:
	if direcao != Vector2.ZERO and dono == null:
		position += direcao * velocidade * delta

	if parar_lentamente:
		direcao = lerp(direcao, Vector2.ZERO, delta/2)

	if direcao == Vector2.ZERO:
		velocidade = velocidade_base

func stickada():
	dono = null
	tempo.start()
	tempo_stickada.start()

func _on_tempo_stickada_timeout() -> void:
	parar_lentamente = true

func _on_tempo_timeout() -> void:
	dono = null

func _on_body_entered(body: Node2D) -> void:
	if dono == null:
		match body.name:
			"static esquerda", "static direita":
				direcao.x *= -1
			"static superior", "static inferior":
				direcao.y *= -1
			"baliza esquerda", "baliza direita":
				direcao.x *= -1
			"GuardaRedesEsquerdo", "GuardaRedesDireito":
				direcao.x *= -1
				direcao.y *= -1
