"""M9: preserve every other role, legacy defaults and planted-foot IK."""
from pathlib import Path
import sys,json,unittest
import numpy as np
from jsonschema.exceptions import ValidationError
HERE=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(HERE))
from creatures.build import checked
from creatures.motion import pose,ROLES

class GroundedDown(unittest.TestCase):
    def test_isolated_animation(self):
        j=json.loads((HERE/"jobs/scavenger_grounded.json").read_text())
        r=checked(j); params=j["animation"]; old={k:v for k,v in params.items() if k!="downLift"}
        for role in ROLES:
            for t in np.linspace(0,1,13):
                a,b=pose(r,role,t,old),pose(r,role,t,params)
                if role!="Down":
                    np.testing.assert_array_equal(a.shift,b.shift)
                    for name in r.names: np.testing.assert_array_equal(a.local[name],b.local[name])
                else:
                    self.assertAlmostEqual(b.shift[1]-a.shift[1],.15*t*t*(3-2*t))
                    for f in ("_r","_l"):
                        np.testing.assert_allclose(b.world("foot"+f)[0],r.j["foot"+f],atol=.001)
        for value in (-.001,.181):
            bad=dict(j,animation=dict(params,downLift=value))
            with self.assertRaises(ValidationError): checked(bad)
if __name__=="__main__":unittest.main()
