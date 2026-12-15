import unittest
import numpy as np
from uv_gate import check,select

A=np.array([[0,0],[1,0],[1,1]],float)
B=np.array([[0,0],[1,1],[0,1]],float)
class GateTests(unittest.TestCase):
    def test_shared_diagonal_2k(self):
        r,_=check([A,B]); self.assertTrue(r['passed']); self.assertEqual(r['covered_pixels'],2048**2)
    def test_reversed_winding(self):
        r,_=check([A[::-1],B]); self.assertTrue(r['passed']); self.assertEqual(r['conflict_pixels'],0)
    def test_overlap(self):
        r,m=check([A,A],32); self.assertFalse(r['passed']); self.assertEqual(r['conflict_pixels'],r['covered_pixels']); self.assertGreater(m.sum(),0)
    def test_triple_overlap_counts_unique_pixels(self):
        r,_=check([A,A,A],32); self.assertEqual(r['conflict_pixels'],r['covered_pixels']); self.assertEqual(r['colliding_faces'],[0,1,2])
    def test_invalid(self):
        t=A.copy(); t[0,0]=1.01; r,_=check([A,t],32); self.assertFalse(r['passed']); self.assertEqual(r['invalid_faces'],[1])
    def test_degenerate(self):
        r,_=check([A,[[0,0],[.5,.5],[1,1]]],32); self.assertEqual(r['degenerate_faces'],[1]); self.assertFalse(r['passed'])
    def test_subpixel(self):
        r,_=check([A,[[0,0],[.001,0],[0,.001]]],32); self.assertEqual(r['uncovered_faces'],[1]); self.assertFalse(r['passed'])
    def test_select(self):
        r=select([('overlap',[A,A]),('valid',[A,B])],32); self.assertEqual(r['selected'],'valid')
    def test_fail_closed(self):
        self.assertIsNone(select([('overlap',[A,A])],32)['selected'])
    def test_exact_11_pixels(self):
        # Duplicate a rectangle 11x1 texels, split into triangles; not a model measurement.
        p=np.array([[0,0],[11,0],[11,1],[0,1]],float)/2048
        t=[p[[0,1,2]],p[[0,2,3]]]*2
        r,_=check(t); self.assertEqual(r['conflict_pixels'],11); self.assertFalse(r['passed'])
if __name__=='__main__': unittest.main()
