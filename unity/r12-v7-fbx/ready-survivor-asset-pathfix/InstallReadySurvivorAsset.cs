using System;
using System.IO;
using System.IO.Compression;
using System.Collections.Generic;
using System.Security.Cryptography;
using System.Text;
using UnityEditor;
using UnityEngine;

namespace Iskazhenie {
    static class InstallReadySurvivorAsset {
        const string After="ab727f2142cf0b7c63600fa281e63480b7763500c3201de8d6e8278b6a1fa5dd";
        const string ModelPath="Assets/Iskazhenie/Models/Resources/IskazhenieBootHandModel/Survivor_RightBoot.fbx";
        static readonly string[] Bases={
            "b27ebcffc2661db2cc846609103fd01c71cf7bb5533598949a9298887d9e86c4", // Boot and Hand
            "5985bc081fd7ec38c17dc4fee2854f870a67d3f1e83d59b7a9ed6a3351fb7ded", // ISKAZHENIE_Authored_Wrists DuelPreview.Ready.txt
            "5eb8ccf256e1a05b8c7425f59c655b566746d9c76a00ed29c9a89b4c4ec01c50", // ISKAZHENIE_Authored_Wrists DuelPreview.Weighted.txt
            "d1ec30a8be07c5ec482b4fcab73b48ff1f23a4b2658d626af81fff19c0fc3001", // ISKAZHENIE_Compact_Stance DuelPreview.txt
            "3fb7fce458fe91861914f44c36e783d7f015f60d203412a57fa394f52421d5e3", // ISKAZHENIE_Direct_Strike DuelPreview.txt
            "e3fdc39c26193b90cb1d68480ffabfcc244733a2177be802cd4486c9933cc1e1", // ISKAZHENIE_Focus_and_Feet DuelPreview.txt
            "c2cce874366fd006cb1b2df44735e1674b4fe31946f6cdf90d561cf549d8331f", // ISKAZHENIE_Duel_R2 DuelPreview.cs, R2 serialized baseline, R2 serialized baseline
            "d3c60ae21d774b24961976640d7d772cd185e193b1616267555a99bdcdbb4e34", // ISKAZHENIE_Survivor_Step DuelPreview.txt
            "b606d6565cf2362aa1f93d065921e16db3d9e0b15ddd0877d981965bf707e19e", // ISKAZHENIE_Living_Idle DuelPreview.txt
            "0d3872693723e0a38a36c3535aac6f21130f701df1fd664cdcd465e2b8f0248e", // ISKAZHENIE_Scavenger_Lunge DuelPreview.txt
            "9446e304b91b495f20f8a64799d35a11b12687e94969a87074fc525442f335bb", // ISKAZHENIE_Lunge_Joint_Fix DuelPreview.txt
            "c43807412d1be2939205235e7aaf4cea3207fcd9587edcbb25380af95e317e4b", // ISKAZHENIE_Combat_Ready DuelPreview.txt
            "83deb968971df7a870406a3aa60a17751f319e91918b6da215186f4eac1026e3", // ISKAZHENIE_Reference_Grounded DuelPreview.txt
            "260c96abd7986bf8b84cd7bafeb6878cc7ac61400bd91627ab6f5844bbf4b5c2", // ISKAZHENIE_Reference_Strike DuelPreview.txt
            "1ed86142143e340b0080ec9ae37dc562a1710189ec039292cce18d4d5684114f", // ISKAZHENIE_Screen_Stance DuelPreview.txt
            "7ca453ade5a521a1e3bc4ad7eb22243f64c3e67ee2e480f291d131aac3d2cb89", // ISKAZHENIE_Straight_Support DuelPreview.txt
            "1e959ee1b6e3093ce5d8c35c4e249bd736914e6993623ead9bed1a0cb4c97455", // ISKAZHENIE_Survivor_Stance DuelPreview.txt
            "5cf64a16f9fe748036db9b6c11f6ff21c35cb25d0ff7fc7cc255e7f4a54ece9e", // ISKAZHENIE_Weight_Shift DuelPreview.txt
            "305a733cf132f8286a93de267ed9f796663062aef7d2f37bc14f8d456d74f9eb", // ISKAZHENIE_Weighted_Strike DuelPreview.txt
        };
        const string EncodedUpdate =
            "H4sIAAAAAAACA+19a4/kyJHY9/0VnIbdIqtY7Krq53Q3pzE7s7OzUK81Zs9KEARBYHclu3jDJmvJqn7sTAOyjPPpIAGWZZxtGDgc" +
            "/MH+rDto9TzrgPMf6PkL90scEZlJJslMVvXsQxLsxU41mcyMyEdkZGRkROSiiNNz65M0nt98kJ7HKTt4b9FM8j5KZ4v5yU0xZxcH" +
            "772XhhesmIVnzPqoeBV+NmVpzKzX71nw32xxmsRnVsHChE2ssyQsCuvpgiUvcnYZsytr3/o4S7P32TS8jLNFLkopJT8E2N86/Qt2" +
            "NremLM9cK8qgRo1Mj9P4IpzHWfokiWfWGUvnLD8BXFNXvDzJLk552Y8mCaOHJ0l4RQ/PWXh5w5/iOf19ysL5tIXkZR6mRZTlF9Z5" +
            "Hs9c6zQJJ+wlPkGRl2F+zqD0FQtnWdoqewydFrB0wnKWW2F+1srwBJqZh9YEuoY/dqDHfjiZh+fMBcT8gZJmgISenkxZMaenf8PO" +
            "XrkJi+YfJKfZFT09D9NJBTxO51aUA8bJd+LJfOry5+csPp/Oq1zfhu7P8k3CHADsIMs4fHw5Lp+C8ulFlrDj2ltQQfu3ixCGJIXh" +
            "KgEeB9mcBrCCJVOqclGShfOyyLOEXVco8E1BUXbW975PBY6zK5a/n6WsaDVKzfEiK2LEWegqq2aUlVMynmZZIoaGzQIWTm6MLX7B" +
            "ksu44B3ZbGRjmKfZIgGq4Q2Vb7yfaUj543fyGGDpeurlIk9P4vPUH0X64XwG0/ZpnEMKVOM4OwsTXV2A0I7Z+TES3DdTxujhGRAB" +
            "PcCXQH4J5JegjQ6+lMQjno/lQyAfOOUoL61miW98/JUXw/BjBTtHX2ZYNvgyn2bslfGVDSsJWjawPdREMTSFWwRTpwJOLzB7YQRe" +
            "ie7Hvk+w41+JXq91eW3kiDEQ30O2h7xBviB7kM/ABifyuSS7ZkKACQoaoC7k5la+SNTOxbQPLoHzWiHQ1SUwXGDGCj+ZZMDTmJUC" +
            "S7KKeZgD45wA+gQZmMVSdnHzGJJyNkvCmxP83ug0/sW1ZuGiYA1uhh32nDPl57PmeI+PrHm2OJs2gBbzHFe4JDxlib+2Bkua/HKZ" +
            "xROLcttOtTYRMSod6yNx2ZDirlHamnOgdrXymdLgcxOUHAklKyZxQHJolI+YpAFTGzgVbQLr61nCvGMOsTaeunxBE3hFhzw7LcZr" +
            "M0pp5kVCVXPNp7Cc/CCBbES96ifgNxF9IYpWv2ACfWmCDtqgcwE6aIHOBeigBTpvgv4I5JtnfDbajU+PZ7PkJsA18X0o+u0wj8N0" +
            "bmvKPxf8v/kNOACbP0MA6pfbOpkZsNTJLo7sB9gKJ2dzmH11NJdhbl1kEyBiQAji1BkrvOMsnBxWUtQje60S0hAPygMfY5mNk0V+" +
            "GV9m+Q/KOjS7CJETfOf1U3a6OAfg5x/keZbbay+nzJrlbBAu5tMsB1mvDc0C4Y/NrbiwLuICRUoP4Itm3LbaccnbX/iE0PuQzUGI" +
            "A9kKuErxUfpkGieTnKWHJ6/iNGWTj1kxlQLWI3ueL1hrcuQsPJvaCDqXkljM1+N3AN4YFVnpLI9BPg4TX6LwimmYcwgHrRLYnbKE" +
            "c5al8zhdsHY2LGyxa2ClfrpIEjcKk+Q0PHtFbxqowASBO2aL+cfh/Az4jT9sZ1K74wwoIJ7ACob9Ibtd08CSwqA+flmos4Ul0cDX" +
            "N2/w17tk+ZxdP8kW6fyBL1uvpop8xeIUYTYzqskdfUa8Qu2Efl+fqezMi64GUI1wm+NXNcFXhw+LvuytbsCpgKMhD5++tKGwpGBY" +
            "sD6k/kgLQ7amDubWxHFUtlQfb1rQ/RR2aHKNB8YlVnMfF3NOfLiE+7SC+2LZBmIr13JflvXw4eOiXiu+ePt8LceaF+xArN4+ofee" +
            "08sBX8pF2geIRl3Y8b9qTRfVKldy7DnYbznwz2NpCFLHRKDS9IkQS4Isgda+tjhrsmye7ARA8dmFB3/OmT10Rzu7u7vj0Y6zIZ8O" +
            "mt37PgNKsYGzXEBR6+xi4paStjWJ80aX49Ril3PRTmTgySWzsRTkdXml2vwYS1CjtQuCOmCQ84BLWz6MmjJK8NbvHCnem1De+2ac" +
            "TnxftMh7GV8woMmjtbufv/3h3ed3//j2P1p3//D2J29/fPf7uz+s7bdLgNiSQPaf3f3T2x/dff72r+5+d/eLfau/1sesjy9wUvfX" +
            "rOcv1vZb88CmLCjE+f5JPGFEHYT6J3e/uvsN4P0x/P5231rbX7v7u7tf3P0S/v3+7U/f/jUk/w6SnT6BgE3+0dq//PjnGpxrUK0f" +
            "3v3h7h/vfvH2L2V+Uh08oC4+WrP++dcW1Bmz/D22cG1Nu5yTkPoCyJrl2J8KMdHgcmjW+rr1gE8CfBRDVX3idPAsTuNiyrPwlGYf" +
            "4BcYwkM5ni0yLImOtDZ2gwaRiNSqOjWq9R7P58BPkASdFuBPZrgAaCQUzj2oKW/e8CZqyRMpz0cq8hZpcYYqoqcsmYeY0hsNh8MW" +
            "tfNO4v1nWIJnFdd5kWfnOSsKG/AM+D6DA2hQJW/j+rr4iGogzpUc7Zo9e1SheAIrEBRbX38gSrwWHEzC4iyMczCRJlnYrQH4yLD2" +
            "YsdyJHKo+zh3B9p9UmsJkfy5NtupKtDn4U1zzjc4CLHVGqtestzd6oeOEwV2V426NS2GIlDVR75sa4MuBe+pOKr3hDR9jnkFbU8f" +
            "av76OuER/aMnf2XteTLN4jNmC37sHHS0Gjf1fM6ZhX4lT3s5eMVu/G+ym9MszCfe2SKHJX/emhOQyTgh+GdvMXsMUvoVgPKuwuIF" +
            "zgk2eTmNi2eo7nNMDML7ZKafAQgzR7Hh3cAaR0qAnmRX6btBfgolO4cEe7U4yxlL/ZcoNPBnY9+KrOYFFuGR9OELSLM8vgjzGwLe" +
            "Akc5IQs0R9suA0fLCl+UFCoqD6nm22GyYLamFxVpCAp4N4/Go2Hvk/gEGaztrK9T4uEJr++UVL2Dh0qOI1sqSxzIut/eZdwuaVfA" +
            "EhaqDVtfr+rkPQ8LqrqhtZOOtg4UMJR00JT8dCQ18YpP84/Dc9ifLybsEYjQ08h7kV3Z452q0e7YaZIVz/j4tAAI184jX32/cY6a" +
            "9LwPqY+GR+rs2V+RMm+NiusXWcE69daYAZU4q6iuZd5uDSZXqSfhNZs01fKUqNFk1s8HKJd6AlAmBPoiJ4vZLMvnyFIfX8eFTo8t" +
            "snxrxtLvhlfaHIgwjsRxhHwLNAr6D3OQ+SZPwiQ+zRsNIZZcV+S8bqnBSn2tX57ErK8rh07r65WybH0dlWHr66T4Wl8nLRelBTwt" +
            "4GnBgVbJU2LS8h4cTq7RUk+8hjrFnaQiv1PdURKfVoOipTbaIkqKrKHyjll6Pp9+3wykJEMColDrCnCgljYqOmLYb8aHugIHcb+v" +
            "YTHaVnwv/r5fgwEJXoKHITLLQSegsiVmQO1J0+ak6vFaRVslJ2z3ZKnuVbWbMFNYHuYXpDytHRtpc+U6TS8/W1LzJ3j0IfNXZ05q" +
            "likITG1wQMu1qvLZUdYJ6Z8fYhrWAxjpKxB/fEFkKNSjHvNbKWxauNq63kuD2iGlLLWYOV4KlA2T/jP1xKAmF4BI6NcqVwdaNsEw" +
            "IrLzyjM3ifxpNrfl85M8gw1JVS0XsTquaKVzODwajKJ99bTOTCfHPvGTqjpl0+lD0EE5tTMqASaXJNo6gxXgci0N1858UfE8x4NA" +
            "fLObJ1aOuWTQKlk72jKUpENAH0s9Ts8FwrLVHHP1Wu+sDohBHWJQhxjUIQYmiHKBYbiWPMvOFsXjdPKMsdbBQf2AGpnh977/WplX" +
            "AWni3a6TQCX3aZgkOPXdFm02+7RVCuburaFqZoZf1dzM8evnpjp2vwxKm9+3ShgYPs7sU8jm1wsBY9Yr5DFvh2K53SPI87FQY8Fo" +
            "t7uecZUFoUZCKNIU+p1kgaDOhDCEeT9Jr+J0YvOEmfNaaJ9InggvZjY+vJiCjG7PXG+8Gbne5m7kOD17FA30mba2tiHXzsMI97wd" +
            "mPG4aUW8o2Hk8qxOU5/SXZU9qMnD7UZNqiO0UnYT1XBJ8gtpJx+n54YDtVLWevPmgVxU4LFcho3bv69+gYIqCiS1ncyhN4q0taL2" +
            "oq3PMbSnqC1DJe+valGuPY/8YWPZ4R2YLebUwNogDLeRHjbHMAyuRQcotc87mzRG8FUHEbaHHBwNroDfGHKE6ehLg1zve8PNUdTD" +
            "3CjmlzD6kL6rpBMUHZDTDOT3kmBn2jywn11cMF9PhbtAhdD/2oIxnqqXBHfEN44fh9dmmh6OsTtHewDQ5WidlhDAYQMp+WLW2HaF" +
            "g9Sb/UrT6fQ4mH1IcXrecDjS1rS4Cvk2prUpOhpG+7ziJ3FqA9beyNseR04vrpmA1IQno5AjSUxXhTPMfHKveox2o76HxGWqzDxM" +
            "z9iJWqXGrNTNA2UqtkEKAkPTJhPMcsYdVfj3B9Vz2QvGiU51n+U4O0ReGLmdUdRXsPeIVjTlgOOfl8VsmJpRD+eZ0+cQaXbxhKqh" +
            "PZxLdVgbG9bLKSsYUD/t260sigo2LyxYypgVxUiBYZwWc2s+xUwRJEMDv1FY03i2geLFRpi+SlgT6CzPojhhHkK3CtixMusVY7OC" +
            "wMhDVbLEecWsM74MWIv0bIrnbROv1d5Jjurkqr3D0RYQxXB3J6KW4vwGbgCU0sNH+DKEL0ju0CEwGFgCU0rqc1pLfa3Xbc5Yyk7U" +
            "ZFe6FYHvKRUZQMW2eE3gcbgZ9SplEq+T4BFA4h3KDEfB36aAlC3meZgc+yVx98vuqWhzQKx73xs+jMwwghJGoIFhHVlYfJ+Dctr0" +
            "g2s+DitQBNBNPJ/S2wxmyRwIijTHuEjNXSvNOB3hm3V6Y8XzgiWRp6dISYkhECKdlic31md4AhZzdOwatqRoyBVfzJB6YMVlnpav" +
            "E2X7oi91TOkmvPLVvRx0/HbUU0SrmeP024qpngCtXU2yJPEHMCu1ecguhSxlYEXw5TAMmiS4XRZ3BgrtI0XJ9DZcHDhuoCwBHxuQ" +
            "i1xlRZrGVyWc6rFG9jXaNdSohWgJnKCjZTPac8qSJwnLZ7bOBllRSXYDCzqABS11pgEYEOw3gbURTZb2UIKzhafZJSsnx4E1yWgO" +
            "RDQngPrxzKewTlmSXWGuC+9PcxtE+5gTNj9W9zywv5W7Glu7T3K1myJnma6jbS/tV8kGrQTRPe00ce58mIVJWxthvbZkYb/ajzZG" +
            "XqsDrxIlBVi3minVwl/XaayEP+jUwRvx4xiiWFJuhkaRWzJwl4QFl5ZQt5rKrjIdXeCALrIsicGluUa/SPeRldBv7gKL4oeVSfWY" +
            "6wzkhPSeXcE+w7XQcNNvirhtGn9ooOcK4EU88W2A2keIIOpuR0YzrlqHQLmvsEd+wH8dB9sLqDpO5qkntFm0FgL1YU2EW8dX0wox" +
            "pvrxrM5D1O2tr25vD4yFGpPXX+YXUVtBNHveZRYIeKAfQy+d220zevdV0tTdqbnrSrPcfZV3Gv2kDf0DGba49T253Gtwqb184wNX" +
            "q4n8JBdut5EA1ZICi1vJGW5N0CnL8KFW3/iQSxYlxr585UQg8wtiKF9z7dmYkRb61LoedYfJttzT8UNSxOLBoI1N4wBczblhWyTv" +
            "aaFAVwkgyo6vtwoBJtAyYE2lFNVX93w4khzuvoSLwmlT+qmDCPr2g3vDUAb3O3R8X6ko+DbiSQLPw5EtF4f2kYxS+BGIj8NR5DyL" +
            "55/MiFPwbrCBGFwlXwPIq9xXq9hoJdf74Ww4OQsvQTBhOerUdZNvVvMV4249nPc46+utIdWCbM7QmSKtCZW+4GPuaGcv6j/0pBzd" +
            "appBtSl65nk8+xZtQuzy/DqeueV8OYcfMfVeyRMEjVkP1NiHcgPMzslBN75z4tdPY65AGPuUm47tetVjnx7pcK5XPbZ6DbcdzfK8" +
            "kCCYrLDLGou0p+x8HIR6nQ2ItPFnuEdPxrAVOPeue/Tbx9/P6PkzLUEIRc6nubSuQKUYbWvcRnMHCgrHGSDIm6Wj9Hg2C9GOpzq+" +
            "MQ5T05uHyk/Gvl0fGKemcdWqr4DXgVht32N4BpOxs2GbhsTp6LnHgE2d4zbH7g5GXBkphg6GbQzDZzQ6a011ZQFQmD9v4BWfIq+b" +
            "W5z3E5ZO+OadHmj8impLH2WLHHb+MTBgYqXfKKAtF2Gc4g6dodeIp1UNl3vMSiXCn45RLG4Pcf3ML3Hc0fZm5Ipao5m2Z9BCqxvR" +
            "1XEpx385gN/dBvANbP095C9XOq5ZF263DMKtoMbEb7GdRmMVIU9jCCbA5FowajtUAdEIJ48L5qu0Z08SWNNJ4nZRFRThqUDk6A/X" +
            "YVqhE7RZd6q0a1CvnlEvq6ixZ2HqCxTehX66SpM+yHpIOlTHJEcq+hq1vWIKAn8aQ9MHk9xFWI055w4eRu5DXS+0xaO+r+g8sHv1" +
            "XReC0NJQrYumrmzecC8Jy0WEqkBk2GLfmtkxcRmyT1L897PTv3AbnvrwI7jMTNhqc4N0yLq+jl8d/PFOoPuhgrIsfnbrkk5ZvEcF" +
            "ElKFtC3Wj6HJq1ita0kDsgijySv0lX/gK47zb97U7CnlN+5I75ARJPfrtx3N2V7lAqyYw7QODn3FgVpvY1NBqY4t77VDkz4o3Fhb" +
            "c6rID5zQF+SBsORuO3lwm2mNfs0vnVXwUKd59Kuz1heG+cJvQ2+VX9r1cbyFr5ZqOktoikKvLitJht8tHR83+0R/RjrCSJMbq+X9" +
            "KDrMsz5BG3R0Xs+tDLKj7+Fsgbps+B8142dsmqFxUfuggyI6AFH7Sht5FRXXFGmASElHyvO+YhuoJRoB0cHZij3ETVZtidVtMl1S" +
            "WRhMD6M2cSvf9fbpdTvHLkUPMSQ8MFV74mi2PzQofOrGAGVpV211R8lAHm29zPIi05c/+nAR5pMP0kuWZDNmz5x9Pt54QgJC7f4o" +
            "MmAgzSKs3Y/ziwqyY1RcqVUWlYPegsJFZ+lbGqzX5jby7c/JFI/KO5tlbAiBoezLAKzcb2NDvy1xMKnmsUH9zTXwfmvmyBgwR/Jh" +
            "X4SHaVeB6B495Tks1+Afwb/ykZIu5bNONbf0UWnNcWB76+sajyPHXDcsJnyMfH9I7aOINkfyYV/EurFnA5P9zYY9Mn7TMQTe/wKh" +
            "9IUqayQRuyNd2dfmpsiAPeIvtQUfxAL/aHgkTSFg0SArh39dz7FRf3X2h/oReyBZv4rp+ezRsBxETLU7x7DkN2TsZzeZVJs38mBB" +
            "6+sYT8jhL3imojtOwSyVRExvUijT+Oijx6vWHVTxgl2Z0iDxsJnW98bj9XUZAYm3gLqM7yG0NZKYjYZUoS8BGgxXMdNnfomlkqPV" +
            "o0NsSul24fuqOwYwl/FutG/MgT4aRwNiQEPN+eBpKYTT7jB0P3Nxa6li98Yto53ahg+7QdaaXNg7N4CFNPSJN+xWycHIca1P/dFA" +
            "47iHmRVCsmP3096nvbA/ht+id9ov4PezpX5SZ1mS8SOsJ/hke6MtNAHcidyROxrU5e8uVgK00rKTwhqSjEegfUJ1wIlk8qSJdwe3" +
            "lg9RxeFSRi9cQWEnHXte1xQopG9CeNWGX5XpN3a2h4AG1263JtBvbG0No5q9oQjLxfUpqnzfNi+sonppaV/ZRvhqZQ7UPYRfq057" +
            "D1HBOPSHb96oRSFBj1cQWeUDdZrN59mFP9od94oNFYQ7z2b+7k4jVQfuIp6g8ZvNQfVHAyipOZQTtmzFDOaOpHKlDUvRFLDP9ash" +
            "HSNtbtjjnjLKQHVAprweVAvH3fS2tikbR6w33uMSq+893IkGkJU3CGZbD3HWC1QD62U5SP7neTibxmcnWLnO3HPpaVNtyhS7anso" +
            "xOq+twlUP9h1VgB0nGWvHs9tHRh36CyfMHWJTGzKSa58bdZHCptGoda9gP3klIQdnERRc4uOwDZwoByNcfpKIDiMgbcHDGWDW0t2" +
            "NYzmJvKj72R5MrGroFhovVAeg6G2QyghQo3CHiYX2UKQxUO38oSKC+1JLXtHHatKkTW+oi4JsXquCE2Vtt1DuU91ljtqLBdEi+ZQ" +
            "9GVlRy9HJxJRC3jME8IuBh6TtRrquv+lgcrez1EOlCej7CxLJ7LzZyyPs4l4idMpsKQXaMiqU9TPxNwP2Azg2RIQB+Fs8L/aWs4O" +
            "K9BHLaLjenR3tqHg319OqzhJ4R8sgkq5DZwZyvuSwE98D6Wq3F1p7nyptVq/ksxdtVLXGK9jQDLxTNHHxDOGF4PHMjikeMZwUF+u" +
            "qXs96SsxeOeHamH6uK0pXdEIWVCQ39xO6M27aVB9QcuS+DbRPNr1ttBGmo+Z0eC6smcWhXveHlqvLikbZQlak9Tx9mFRA165DPvG" +
            "hvUBMAkubPAwMAW8ZBekvCpIwTohhaxnkWOCxWO7uXhaWVgYwAaFfLK9xBMeNonnTbPcitVW8UjlsLg2HpT0edf1RiiDOfojEh0U" +
            "MXQu9h4UHpqOV+pleRxUhQLsAfSygLEZ9Xl/9rzd1arCwZUNEqVH6MeySnERi1V2x2AzGsgKPFyxMwiE2p6taEDN6YBAkjwPb+DL" +
            "Ca6etIjpb9hyoQaPF6470Y/YYCcy6FnmGTEJUa6vmKlCLctOR3ttp2EzvTsqKQS+75nOkiYYJEZdgp8BHb/Mys2ywOzyimiAVK3W" +
            "LegEh72kwoWtfIgnADWe37hUARf2erLLe22Iq5yV5AtY58sD13pviv1FZawDu0gyczjQZVP89/UVEPk4I6EjZ5dOm7W5SpPFSjoB" +
            "LuBWb8U0Tl01yGg2dzR6HG7qgl8r8iLLCB8BKGm56mhq6EL8jypeOTQJYwE8Paz7aDoHFrWunRW/uvxof+XTrNKyi+xNzJYfNeso" +
            "rEW9R6jhZpsZ7vwRpn5lfTAAHAfyGNfHj6bDTQxzcahEqKgsCwaKZQF6QQyBeb55M3nka60UBiKHlPY0sX7KI0msz8ZEb0dtEhEI" +
            "E3YENo2Lyq2GYPn6ug/cBphsR52E+J5k6bnBEmOgtcToT3oTNMXo6aUCNGzwtTYrQ1ePharQo9/m7pKGH1rdx1bzLH1qaiUF9RCh" +
            "VmxFMX3ZTqcyWrzHtG2QcAf54iTTscsG863N7EFrZtZSnJ4KtN5wgrMCvhp3GdSwu8pMqn2AvbwKvamxU1gQnyVd+7hKglcPUwRB" +
            "UnQ5zb6N0g9RwIy6pXd+AE+y+fkx/CHTOcqWzY95ciCSA5Ec/FmK7+/uP3gv0Z0UCP5Y+l+9+Kgnim9sezs6rzocTd+WHmPj0nML" +
            "hXeuHnH6OhN2KfJstkuAnA+yk6aYKgwhI36IDm0o61ZGelBzgdXpcSoyu55IoR6JQppnoW7gCuVJ6yzL8kmcwrQCGT9Oz5LFhAyz" +
            "cJNQAFtCnzwQd4juW/5YH0UWi+kYGwgQA8jiloC0EK61KBikFoXYQFiTuKDz7QsMsGWl7JKh8154boWiZhl6FXr39t44WMnHQuPJ" +
            "KWP0KgYu5kAZjQxl+Nc+UcaB1lb7VVJb5t1uW1nUENuldNE08CotYdUcNdstaaD/p+dxsbz/ekbPCOGtYeyTHyzrki/d9WKF1gBC" +
            "/eniVzS+y6r1NbpPvIvHRBltqwy73gqxf1yGkqf49C9xwGQQ+29WweR56H1c08W3Z1U4efqG7/RNgyBoIQgqBEETQVAhCJoIAl1I" +
            "/jJamFxf64fMxxQfTDaHnp7xKGGiduXHoPyoCRemYjJHC1PP1IftupbBp1qigDYrxh/ila3ySSjyU7AEhBJiSIAqha3mzRkVSJPg" +
            "xgxxiIzXlzhGCIEOguaaEz2EZlwiUQE1chCvSS3lWVeAIvWmkxbkoAU5aEEOOiDrww8RYYvoQ1XCC3Hng2u+FEaZTxndOeFq1hxD" +
            "hzYKB62YRK37WmohiWqNMcUSYt0BiVaCoS6ZugLL/HBrZd7VDbfVF4ZgRK0m3y8WkeEwp4pgIiPtCImcjDf5M2xoG0fwiskAj1Sy" +
            "YUMm8WyMLVR6OPHX6xLode+6Z29G6OFy3Vn6uNqXVaVHO1AMIYyiwbUj/mijCsk1qoxt1MmCDbu6d92atTdiA/U2pa85iJDk3QPl" +
            "8qZ3CSG0SyGENv94IYR2d/UhhLa3Vg4h9NWFtloa4WUMfdNbIaKLLloK0j2PTFLXwANunv7HiWjwR2OkS+MZ6Ditq2OrS82qGvta" +
            "s2yihgdoiksrhBswiywawIEJsHQ4l+zPGEbgzzgkgGybOSLA1+zdLytkdu6/t6P+PbxJvpx9olk67PS3N8uFyx3v60v0F/O7//Lc" +
            "4jt73uwUL33N5cz/Ar7mEt+7+Jq/m5t31+DrLnq8v9d3F52o27jaDZFyjiw1U9I7EKuHI251q2U215vIyX7jgNCvmApigQE/pDRX" +
            "Q0KvbULvcxr7Wn9m1zguqR3GGEXHRnsasmnHgQ+d72nBms9Y68P87idZWs1sLsiijI/BCaN1cis3MmHEPries7TAaYuhA5Ye6Upn" +
            "V1/tiP8HD3rLnv7/Z7xLz3iFdRcQoqLYQYZDpKgEI2jv6KDMYVXj3a3IlTQ92NyKnDdvMMejyti9RtFl3j56Qy+hBLppEzczK5/9" +
            "yhbgg6M9WkuXwCtx9rqOeR31nLfBWBX21TTZtWUFehWa2tmvWzv7dQ79zd1oyeWddZfBulYEQ5U+NhwIv6sB55/dUW8ZugYviPFr" +
            "8RRd+DRZFpJXhM3xS6NzJHsBjgA4f1TL0FMyzew0Da3IoCcao8c6nyes21B0GaQlNy+YvCTFd2ix/tKDvv6KBNpmDUqC7bgjAR0k" +
            "JZKWVeF2ZNjAbGxYdPklP9qOJ2yAtm5ywkFKAjCh1xgFHMUF/SJDM1jKz5c8VGzIg3CvY/s4iwGPvxf1R5tRD4mqv0XhgpDI+iMP" +
            "I4GKgT7ogBKezRehjCDBo0aoSrSyC0rqc/WflWlojO+yshWuGs+Cmjng1XQH493IHe+2HLWWbfi6rHW9PegpTsn3s9OtR14d4DAI" +
            "Cu+PHpZD4Qw8fNNEYZWZvV0Dfh5S1ooo5nCSZa+sWVgUVnaVcmf+FHhrqckqyDM5FJzAOstyeYEioFYCzDZWhIZDfT3yhfAfNiuT" +
            "hQuxmYfyGLe+Qcuo5QTVNUCm++Iqv/4OB2ddnW6b3fsU97XcwBy2mBdo5VFTHsoIz6/YjQwZlGeLcz690Qz9G0UT5CSG3Wo+gcJh" +
            "CluGeMYVVhjlt/C4fhJ6OosTK4wwMANB4mg8rafatT875N14ZIjKPgK2zXM46MJu0NrujlBru7fdmjzt7pT4+J/95yLKggClCdQG" +
            "tXzkmxbTd70EqRYMVr2r6KvRnWrZVM2X1nQrk9s+y3KhRzTnififNoaq7o4mt330RWCdex6A1YfPOJlnh6jYd2qnYNRsvHUDxIKH" +
            "kVujJ566F2nIAUDtbmtBIRS6lKB9oLDbpkwNAH6hQb04ntDULzlo3yBdxrEwM7OaICHFWilBKI5H9zk1U+UkCuVtmsJ4yKTxQJYl" +
            "KzFSpLiGSU7HUXvtoxkUZ3jJQ1+EUjR6uOcXGh+MVe6WomusLxoydheqr2sDoNyN0Hl42WrfQC9GroxUBnG3lRMsjP8f9UTT+xij" +
            "vidP9TphLXMoga43h/qmaPchj3knpbYDuttAiJ7AZSyGviGuhVekkS8VSB7nINxVHljkeWW+4O0LO6oIEuVhvdpgl+1rZbSZJXPc" +
            "sINdMvVX8j/s2DnqoptiLjSwHo7/NOYI2Tfb97pd7p123W/eIKZ7uU1OfMNGTz1q3osG3ubediV8t2OM1k6Sx9Dx/fLCAi6ukxU1" +
            "no3XqwGiA9AW3SdY5xVuSRyuJA3cyUxcgkT76RL4MucIFUmlN+aOUNU7n6bV+xXmL1X9V3R/RfkqWEtXmMzKTXcJKUrG4VONqkWA" +
            "2GsyoU7wWd1RTzVmpob5VF2TwR3flLY9oiRqV+Jx3NN2LvnRrWFsT70QWroJVHhKf83tRf13TQSswXVFV4tOHZR89T1NNMeWHnmn" +
            "YwWW+mzj3JKbg9SkFA57Yf+0dzoY98LeqWKav10a6svIuXrbk4vw+r6gR9uj1WBPagEr6+cIIOGClBteO/dT5MuBL8dAXouDViSV" +
            "52vDjqRy0L3PAcBOl9JQaP6hjwbQR0u0+uSL0NHNXUp8fg/OFZ9zZas7NPqETAuDT8s6jAa98Qm/gqNTffaXw+HKqpYpTq8Osxly" +
            "y+T32sBXZyaDOnpXNq6R7vRYhxesakaEAs+gVAcQMiErybLWIp2IbXzOJALyZ4EOzy+MipeOizcNRnt/vlf9cX9rVrsAWN4AeiA+" +
            "Br7mos+2lQ+CgV7AAmb2GV8cm1qP5VXzRNWWeWUxCRAEHQiCOoJ32DZE4RnIYdiOPuLqHImazSOUq27pxbhfBEmkaNVtdECDD88g" +
            "ZxlljLQkvvzufZRewj6AlSJHmY8watZXqLlG6MO2fM2XQ/7pXDmGUC7iCTd2scvLGSRgjQEY3/QV0NeTY7+qqMC7byBAiWPQvIxj" +
            "KdUJXIH/4J2RBSshk+ataE2lNGy8E+2PHkYufQiUD5C4P96JDFegHdfEifJmrPgc2DA/Q0VydGVPqjV0B7wSHOWxY8AQrIIhkBgC" +
            "DYZANMpZdsm16S6Q49Y1ILVyerDBUrCBFmwQmBZGPI+obsazRHBI2jc6xLUKeYneDSz6ZZR9SSZNcKdsfsUYvxePTHFR25Dx1XTG" +
            "KQ2XWDXb/CqzIlgm266YZxRs7JlY/arwY0faSGRNwtbySNoEUEg7E7sf1LCuunpymG1W2MDFj4Cje8BWdE7fXXlmaBC4g00M1zPU" +
            "MbEK/orzgreqDn5rK3Lhn2Y+1E/JlmIog+5okDyENsA/p2dvbUYbD7WtwSD1ODfC5AtG/TeOieYSIE2gfF6HEuAku+pWrWigtulJ" +
            "h1pL6Lpb4wyx9yvqGrwbX6rfDbcMSzC4L5sSARJpXtLtutI+4Ty12wTmGKvIXfS01fN29sqrLKkn0FOhwqitLYHrRBashCxAO6hV" +
            "kAXmbQ2wYpbiGSUaIhH3lreTFhh4KwovYowTz5k5SLTWpAw/q11olnWVkVCMnSL9GzthBqu0vRXKCK/shCl+yvSxjGQYd5a40HIX" +
            "Hx7jhhrf6EEbjAhPODErRb3FrE/aYQ9EVpJtL2FaT6zX1jmbW9LNqyz/yN9bX5cw5AvhHpTVeeQNt0BgvO06/6taSr/4Knno975v" +
            "gUgPmVjRtFCtXgErbsqUlAtWTOvHmhWOGf7qTHrxouVGfCW9ysu8pcJqVDyYIJpvXJG+V3i27CPgDjNVnqt21QpvSCMSMEDZ8Hnm" +
            "+4YF0aiW1GCYXJ0A00+Oh+EonAJi+DgAXjkeL1CosglCZxQyKsu7TXt4Trm8m0cD6oc3b8T74QBDu755UxnyqhsxfmxDop/ziJyy" +
            "unxAFe1YG4imi+ROkmjdH3ij4Xa0vk6vh3RearDAQq0djp9XzqZ+38fwk9QH0Kbqq/O6evbF54MqiaaZTxgPbg23FlQ15LTRQxs6" +
            "WU2RRud9y2orZ7u2svBR1hUeG1WVrMFc0w4bGD3FtxiJErjtmF2yhDiJkvipW7EBHtBlKVPRWRNRSY9Yo5yLn35BVlFjO/fYnHLr" +
            "OtUsTtQOMAzEI60RVTJn0Mo3Sui0hjMY/dIi1zKCcwcjDPwKYp3bzWuc3qdLfUdwvJ4lWZaLu7Z46nkONDihIW6N6IoDpnetpSmm" +
            "dhvScdV1HWYfvAOUig3US+g5JPIkGNH9Xlt0wddWTfvSpXnFVha2ZtWKsHP8KtKx9wyPcdce5ywN+cc1zW6CPgQoW+Us9+ntiH5r" +
            "UY4PZY5HtrNfj0j8JatLa/XhetOl6lNcYlhBii5jbOaTV3EKW7CPIWvVForS3LYNI3DC1Ms3RHmnVTQNZ8U0m5ODKEK2NR0cp6gz" +
            "0m1XDuTnwNftM9pC5odEU5IacCtSj1+H/83zG03ESGnShuaY/vAA/xxu0h+jy2f9mh/Yl5IDg+G6mmrqoQ6M+qNMsh1+D14z1WDk" +
            "qwgauRgolDX4oBjqKoknr+hGPnrFNMz5uHcs9tVEFqXeD18xGlE5xp3Nl2MtBSJflvJkirkcdVgl7ZYyLo8ChOTvlrUqlUF0cN9R" +
            "Gd7hBqgBQg10UHNNoFuzW60UB5CYxh0jo92qV6uy9v53bJ/SBR1N1W7RtdCV2915HPCyL0xN7rjnSXUwAo71Xb/GuLxTnKkoxl97" +
            "N911x1piQIRjX7PCAeBlQ63CCEwwugZWTh7EI1ZG7YgRI+sGQWjaMIIajGBV+mqIgWfopmCf3BRzduF9cH3GZqRqZdca0utowH3q" +
            "VR8fEBTqna27Ie0pO12ce8fZ+XfCHK9ktdfKO+so/N9Zxb2tRRpehnGC1/fsW2t9du0ByynwpLRhMEsG9cmNvp3tVUHjasarVszz" +
            "7KZkaStdprnk3vkVb6y77bSDqy536raDE7H1+X1iE7Q+5m/k6MBfMdvzGUXv1x8R3sefStxs1mEUR7INv+q2ZnWjVLEWMKqsaZXq" +
            "jfeiPpl8CN8EzTFXeasSxzUojzmNVq2V+qtp27rd1eJsxtLHcxzuuiuYsLNXvMjaBptANzdWxpVy2YxLYLhy34RXit3m2RSSigQZ" +
            "RXLDHYjQ84A7DXvvGdgr3sJi2kGVTa1tlkoFSs8b7jXmaVlioN4Uq9qyRG7VgTf9sgpOr+qgjnjw5fBojp/1VOnc33hWRmOvKlrt" +
            "DzUqYqrPF7F23dyM+uOtSO2BXgtwt71red3bymau+Ii+T5q5/uXGfPrafDS/+I0YfW8Hdo5jfn0XjIreYo3hgeakVXRzb2lRnIgY" +
            "aFbjJTnyRrtRf+TtRE4PgfTbWcbe3ibyM8yxqbMPeFe30cq3TSWKygWvvAKjZQ1hKCnP4WR7oehuZ9GS9Cqkopuh1ePtFcsqDVUw" +
            "73SWxjlWRzyQmMlvsqusXIdUxAMF82Z38dJquNZnFfY9oAKPmyNzkKsAC2rAlLbgUrilhdXgJ99KP/zko3e4bLp9OZt1VbsdbqNw" +
            "p/VL4TYKjWtGMvGhArDKwMJ4fWBVzzhr4M/W9ZbHMag3hxVu4Y6aSyeWfT+7powBujTuuXvu1WC04+5sO+7a3X+7+x93//3uZ3f/" +
            "5e5v7v4W3v7G+udfW8FobH17d00D6jg8ZUkFbDwEzg3gtobuGMD9q7W7n7/9yd2v7n5z9w9vfwy/v7Vec5npduN16e2I6zysg5Bo" +
            "ITLr7u/ufnH3S/j3+7c/ffvXUOp31mu6yFMtRHej8lLNeonbtlCftyj8Wbgo2ORoDaG+/fd3v777xdo+v9qU0v4ANfvR3R/e/nBt" +
            "n9+XzS+UPUqwYfs0wKjaiospALF55R8NRdG/v/scK7q2T69vfwh1/hUk/W+o8+drmjunOLjmddZH0E3/E6D90nrNM2Ajb7ErXgsd" +
            "H4uTl9lH6dyWfHwC0ywB1jIAhu5sjIbDoXNrvf13WBEOqd2HUM2llDAFOtji1DDa3nFc3oV6J/kr374abI6djc02WHk96Quyc8Hm" +
            "aG5MJ/yL+Ryki7IKozHWYXPonl65W3tAj//yH/6Tdffzu8/f/vDtX645TinHfIQXb9vqvaArItjpA+gmjp9bd/8Lx+3tj4AOOrDw" +
            "y8JXwzQeAqZeuz3/2YJ59Zu7X3fhwTtMndW6dX2d08yTMAXem6zey7s7WKnNIU76n939E0yCz9/+FZKJ9X/+61qfA0WIheO8z85h" +
            "zZU3w2Oiu6RP1No+4DNwfZ3PL19c2AxbN3H9/L0GTq22Mnuh0mMXOJRmdy7QIr4DPvG5IpNilfo85YSe02bk71tjo9qqUDMZjHuN" +
            "mlcsCVgGzFb493tkkkB+P+W8RHIqx+F5ZSeuPrxbw6qf/pb66SfAfYFj/eHutwAWJGo2f4YLjq0ZOrG4wLrTXBJv37t97/8Cufqe" +
            "UF3CAAA=";
        static string ReadEmbeddedUpdate(){
            using(var bytes=new MemoryStream(Convert.FromBase64String(EncodedUpdate),false))
            using(var zip=new GZipStream(bytes,CompressionMode.Decompress))
            using(var reader=new StreamReader(zip,Encoding.UTF8))
                return reader.ReadToEnd();
        }
        static bool IsDuelSource(string path){
            return !string.IsNullOrEmpty(path)&&path.StartsWith("Assets/",StringComparison.Ordinal)
                &&string.Equals(Path.GetFileName(path),"DuelPreview.cs",StringComparison.OrdinalIgnoreCase);
        }
        static string ResolveDuelScript(){
            var candidates=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach(var behaviour in Resources.FindObjectsOfTypeAll<MonoBehaviour>()){
                if(!behaviour||EditorUtility.IsPersistent(behaviour)||!behaviour.gameObject.scene.IsValid()
                        ||!behaviour.gameObject.scene.isLoaded||behaviour.GetType().FullName!="Iskazhenie.DuelPreview")continue;
                var mono=MonoScript.FromMonoBehaviour(behaviour);
                var path=mono?AssetDatabase.GetAssetPath(mono):null;
                if(IsDuelSource(path))candidates.Add(path);
            }
            if(candidates.Count==0){
                foreach(string guid in AssetDatabase.FindAssets("DuelPreview t:MonoScript",new[]{"Assets"})){
                    string path=AssetDatabase.GUIDToAssetPath(guid);
                    if(!IsDuelSource(path))continue;
                    var mono=AssetDatabase.LoadAssetAtPath<MonoScript>(path);
                    if(mono&&mono.GetClass()?.FullName=="Iskazhenie.DuelPreview")candidates.Add(path);
                }
            }
            if(candidates.Count==1)foreach(string path in candidates)return path;
            if(candidates.Count>1)throw new InvalidOperationException("More than one DuelPreview.cs is in use. No scripts were replaced. Open only your duel scene and retry.");
            throw new InvalidOperationException("Unity cannot find a DuelPreview.cs linked to the duel. No scripts were replaced. Open your saved duel scene and retry.");
        }
        static bool SameMeshLayout(Mesh a,Mesh b){
            return a&&b&&a.vertexCount==b.vertexCount&&a.subMeshCount==b.subMeshCount;
        }
        static void ValidatePreparedModel(){
            var original=AssetDatabase.LoadAssetAtPath<GameObject>("Assets/Iskazhenie/Models/Survivor.fbx");
            var authored=AssetDatabase.LoadAssetAtPath<GameObject>(ModelPath);
            if(!original||!authored)throw new InvalidOperationException("Import the complete package: a Survivor FBX asset is missing. No script was replaced.");
            var from=original.GetComponentsInChildren<SkinnedMeshRenderer>(true);
            var to=authored.GetComponentsInChildren<SkinnedMeshRenderer>(true);
            if(from.Length==0||to.Length==0)throw new InvalidOperationException("Unity did not import the authored skin. No script was replaced.");
            foreach(var a in from){
                if(!a.sharedMesh)continue;
                bool exact=false;
                int layouts=0;
                foreach(var b in to){
                    if(!SameMeshLayout(a.sharedMesh,b.sharedMesh))continue;
                    layouts++;
                    if(a.sharedMesh.name==b.sharedMesh.name)exact=true;
                }
                if(!exact&&layouts!=1)throw new InvalidOperationException("Prepared boot model has a different skin layout: "+a.sharedMesh.name+". No script was replaced.");
            }
        }
        static string Hash(string value) {
            var normalized=value.TrimStart((char)0xFEFF).Replace("\r\n","\n");
            using (var sha=SHA256.Create())
                return BitConverter.ToString(sha.ComputeHash(Encoding.UTF8.GetBytes(normalized))).Replace("-","").ToLowerInvariant();
        }
        [MenuItem("Iskazhenie/Apply Ready Survivor Asset")]
        static void Apply(){
            if(EditorApplication.isPlayingOrWillChangePlaymode){
                EditorUtility.DisplayDialog("Ready Survivor Asset","Stop Play first.","OK");return;
            }
            try {
                string assetPath=ResolveDuelScript();
                string root=Directory.GetParent(Application.dataPath).FullName;
                string assets=Path.GetFullPath(Application.dataPath).TrimEnd(Path.DirectorySeparatorChar,Path.AltDirectorySeparatorChar)+Path.DirectorySeparatorChar;
                string target=Path.GetFullPath(Path.Combine(root,assetPath));
                if(!target.StartsWith(assets,StringComparison.OrdinalIgnoreCase)||!File.Exists(target))
                    throw new InvalidOperationException("Unity identified the script but it is unavailable on disk: "+assetPath);
                var old=File.ReadAllText(target);
                string before=Hash(old);
                if(before==After){Debug.Log("Ready Survivor Asset is already installed.");return;}
                if(Array.IndexOf(Bases,before)<0){
                    EditorGUIUtility.systemCopyBuffer=before;
                    EditorUtility.DisplayDialog("Ready Survivor Asset",
                        "This project has an unrecognized local DuelPreview.cs. No project files were changed.\n\n"
                        +"Its version code has been copied. Paste it into the chat to identify this copy.","OK");
                    return;
                }
                string next=ReadEmbeddedUpdate();
                if(Hash(next)!=After)throw new InvalidOperationException("The update file is incomplete.");
                ValidatePreparedModel();
                string backup=Path.Combine(root,"IskazhenieBackup");
                Directory.CreateDirectory(backup);
                var backupFile=Path.Combine(backup,"DuelPreview.before-ready-survivor-asset-"+before.Substring(0,12)+".cs.txt");
                if(!File.Exists(backupFile))File.WriteAllText(backupFile,old,new UTF8Encoding(false));
                string staged=Path.Combine(backup,"DuelPreview.ready-survivor-asset.staged");
                File.WriteAllText(staged,next,new UTF8Encoding(false));
                File.Replace(staged,target,null);
                AssetDatabase.ImportAsset(assetPath,ImportAssetOptions.ForceUpdate);
                Debug.Log("Ready Survivor Asset installed from embedded update. Press Play in the duel scene.");
            } catch(Exception ex){
                Debug.LogError("Ready Survivor Asset could not be applied: "+ex.Message);
                EditorUtility.DisplayDialog("Ready Survivor Asset",ex.Message,"OK");
            }
        }
    }
}
