"""Offline byte and wiring checks for the current full Unity archive, not a Play Mode test."""
from pathlib import Path
import hashlib
import json

root = Path(__file__).resolve().parent.parent
manifest = json.loads((root / "SHA256SUMS.json").read_text(encoding="utf-8"))
for name, expected in manifest.items():
    f = root / name
    # The GitHub source folder does not need to be an installed Unity checkout.
    assert f.is_file(), f"Missing {name}; use the full Drive archive for this check."
    assert hashlib.sha256(f.read_bytes()).hexdigest() == expected, name

assets = root / "UnityProject/Assets"
campaign = assets / "IskazhenieCampaign"
data = campaign / "Resources"
credits = json.loads((data / "AstraCampaign.json").read_text(encoding="utf-8"))
oracle = json.loads((data / "AstraCombatOracle.json").read_text(encoding="utf-8"))
assert [c["level"] for c in credits["chapters"]] == [1, 20, 30, 40, 50]
assert [e["id"] for e in credits["enemies"] if e["nativeRig"]] == ["scavenger", "medic_ch1"]
assert sum(len(run["steps"]) for run in oracle["runs"]) == 624
shell = (campaign / "Interface/CampaignShell.cs").read_text(encoding="utf-8")
duel = (assets / "IskazhenieFieldHit/Runtime/FieldHitDuel.cs").read_text(encoding="utf-8")
baker = (campaign / "Editor/ApprovedCenterBaker.cs").read_text(encoding="utf-8")
assert "C.ChapterOpen(2,P.Level)" in shell and "ShelterHub.Draw(" in shell
assert 'if(B("Начать бой"))' in shell and "EnterArenaTest(e)" in shell
assert (data / "ChapterOneMedic/Dossier.png").is_file()
assert (assets / "IskazhenieFieldHit/Runtime/MedicInfectionFx.cs").is_file()
assert "Победы: {P.wins}    Поражения: {P.losses}" in shell
assert "V2.29 / ОДИН КЛИП" in duel and "Pose(hero,approvedNativeStrike,phase)" in duel
assert "RecoilStep(p,false)" in duel and "ScavengerRecoilPhase" not in duel
assert "Survivor_Center_Approved.anim" in baker and "fx.approvedNativeStrike=shared;" in baker
medic=(assets / "IskazhenieFieldHit/Runtime/MedicInfectionFx.cs").read_text(encoding="utf-8")
session=(campaign / "Integration/CampaignSession.cs").read_text(encoding="utf-8")
assert "CaptureMedicSoles();" in duel and "medicIdleLegPosition[i]" in medic
assert "CreateMedicBloodFallback" in medic and "BuildMedicGlow" in medic
assert "ResetAbandonedRunInMenu" in shell and "Active.Battle.Hero.HP=Active.Battle.Hero.MaxHP" in session
assert (assets / "IskazhenieMedicLook/Resources/MedicLookPatch/MedicColor.bytes").is_file()
assert (assets / "IskazhenieMedicIdle/Resources/MedicClothVisible/MedicBloodVisible.shader").is_file()
assert (assets / "IskazhenieMedicMotion/Resources/MedicInfectionVisible/MedicVeinsVisible.shader").is_file()
print(f"Verified {len(manifest)} entries, chapter and hub wiring, fight V2.29, and 624 unchanged oracle cases. Unity not run.")
