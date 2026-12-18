using System;
using Iskazhenie;
static class RulesTests {
    static void Check(bool v, string name) { if (!v) throw new Exception(name); }
    static void Main() {
        var d = new TurnDuel();
        Check(d.Resolve(Command.Attack, Direction.Up, .85).Hit == false && d.EnemyHp == 400, "Miss");
        Check(d.Resolve(Command.Attack, Direction.Center, .1).Amount == 30, "Enemy armor-adjusted hit");
        Check(d.Resolve(Command.Heal, Direction.Center, .1).Amount == 30 && d.Heals == 0, "Heal consumes item");
        foreach (var seq in new[] {new[] {Direction.Up,Direction.Up,Direction.Down}, new[] {Direction.Down,Direction.Center,Direction.Up,Direction.Center}}) {
            d = new TurnDuel();
            for(var i=0;i<seq.Length;i++) {
                var a=d.Resolve(Command.Attack,seq[i],.1);
                Check(a.Amount==(i<seq.Length-1?59:seq.Length==3?88:102), "Combo amount");
                d.Resolve(Command.Timeout,Direction.Center,0);
            }
        }
        Check(TurnDuel.Progress(300,true,false)==TurnDuel.Contact, "Impact hold");
        Check(TurnDuel.Progress(300,false,false)>TurnDuel.Contact, "No hold on miss");
        Check(TurnDuel.Progress(300,true,true)<TurnDuel.Contact, "Replay has no live contact hold");
        Console.WriteLine("PASS");
    }
}
