Shader "Iskazhenie/MedicInfectionVisible" {
    Properties { _MainTex ("Veins", 2D) = "white" {} _Color ("Color", Color) = (1,1,1,1) }
    SubShader {
        Tags { "Queue"="Transparent+75" "RenderType"="Transparent" }
        Blend SrcAlpha OneMinusSrcAlpha
        ZWrite Off
        ZTest LEqual
        Cull Off
        Pass {
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "UnityCG.cginc"
            sampler2D _MainTex;
            float4 _Color;
            struct Input { float4 vertex : POSITION; float2 uv : TEXCOORD0; };
            struct Output { float4 pos : SV_POSITION; float2 uv : TEXCOORD0; };
            Output vert(Input v) { Output o; o.pos=UnityObjectToClipPos(v.vertex); o.uv=v.uv; return o; }
            fixed4 frag(Output i) : SV_Target {
                fixed4 c=tex2D(_MainTex,i.uv)*_Color;
                // Hue is explicit even on low-light armor, and independent of scene lighting.
                half front=saturate((c.g-.65h)*3.2h);
                c.rgb=lerp(half3(.055h,.77h,.52h),half3(.27h,1.0h,.84h),front);
                c.a=saturate(c.a*1.12h);
                return c;
            }
            ENDCG
        }
    }
    Fallback Off
}
