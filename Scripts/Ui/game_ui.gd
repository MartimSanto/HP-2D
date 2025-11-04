extends CanvasLayer
@onready var subtitle: Label = $Subtitle

var Host : Mapa
@export var GameEndedLabels : Dictionary[String,String]={
	"Team1":"A Equipa Azul ganhou",
	"Team2":"A Equipa Vermelha ganhou",
	"Draw":"Ficou Empatado",
}


func _ready() -> void:
	hide()

func _process(delta: float) -> void:
	if not Host:
		Host = MatchManager.current_game
		Host.game_ended.connect(game_ended)
		return

func game_ended():
	show()
	get_tree().paused=true
	_define_text()

func _define_text():
	if Host.golos_equipe1 > Host.golos_equipe2:
		subtitle.text=GameEndedLabels["Team1"]
	elif Host.golos_equipe1 < Host.golos_equipe2:
		subtitle.text=GameEndedLabels["Team2"]
	else:
		subtitle.text=GameEndedLabels["Draw"]

func _on_recomecar_pressed() -> void:
	get_tree().paused=false
	get_tree().change_scene_to_file("res://Campos/mapa_1v1.tscn")


func _on_voltar_pressed() -> void:
	get_tree().paused=false
	get_tree().change_scene_to_file("res://Menus/menu.tscn")


func _on_sair_pressed() -> void:
	get_tree().quit()
